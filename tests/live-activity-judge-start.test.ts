/**
 * The judge's server card, the remote start, the heartbeat, who may wake the dispatch, and the contract with Swift.
 * In-memory store and sender only: no network, no Firestore, nothing sent to Apple.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { liveActivityPayload, APNS_TOKEN_PATTERN, type ApnsSender } from '../server/apns-push';
import {
  CLAIM_COLLECTION, LIVE_COLLECTION, START_LEDGER_COLLECTION, START_TOKEN_COLLECTION, appleReferenceSeconds,
  OVERRUN_FACTOR, OVERRUN_MIN_MINUTES, REST_EVERY, createLiveActivityService, liveRelevance, planJudgeLivePush, planQueueLivePush, startAlert, type LiveRepo,
} from '../server/live-activity-push';
import { changedCompetition, handleLiveWake, heartbeatBooker, spacedRunner, triggerClaimsAllowed } from '../server/live-activity-wake';
import { installNativeLiveActivityBridge, liveRegistrationFrom, liveStartTokenFrom } from '../src/native/nativeLiveActivity';

const NOW = Date.parse('2026-12-10T09:00:00Z');
const TOKEN = 'ab'.repeat(40);
const ACT = 'A1B2C3D4-0000-4000-8000-000000000001';
const DEVICE = 'D1D2D3D4-0000-4000-8000-000000000001';
const ROOT = 'organizations/org1/competitions/comp1';
const me = { uid: 'u-me', email: 'me@x.kw', role: 'participant', organizationId: 'org1', competitionId: 'comp1' };
const judge = { uid: 'u-j', email: 'j@x.kw', role: 'judge', organizationId: 'org1', competitionId: 'comp1' };

function memoryRepo(seed: Record<string, Record<string, unknown>>) {
  const docs = new Map(Object.entries(seed));
  const repo: LiveRepo & { docs: typeof docs } = {
    docs,
    async get(path) { return docs.get(path) ?? null; },
    async createAtomically(list) {
      if (list.some(d => docs.has(d.path))) throw new Error('FIRESTORE_CONFLICT');
      for (const d of list) docs.set(d.path, d.data);
    },
    async commitAtomically({ upserts = [], deletes = [] }) { for (const u of upserts) docs.set(u.path, u.data); for (const d of deletes) docs.delete(d); },
    async delete(path) { docs.delete(path); },
    async patchFields(path, fields) {
      const current = docs.get(path);
      if (!current) throw new Error('FIRESTORE_NOT_FOUND');
      docs.set(path, { ...current, ...fields });
    },
    async queryEquals(collection, equals, limit = 500, after) {
      return [...docs.keys()].sort()
        .filter(path => path.split('/').slice(0, -1).join('/') === collection && (after === undefined || path > after))
        .map(path => ({ path, data: docs.get(path)! }))
        .filter(r => Object.entries(equals).every(([k, v]) => r.data[k] === v))
        .slice(0, limit);
    },
  };
  return repo;
}

function fakeSender() {
  const sent: any[] = [];
  const sender = {
    configured: () => true,
    send: async () => ({ ok: true, gone: false, status: 200 }),
    sendLiveActivity: async (token: string, u: any) => { sent.push({ token, ...u }); return { ok: true, gone: false, status: 200 }; },
  } as unknown as ApnsSender;
  return { sender, sent };
}

const committee = { name: 'Panel A', nameArabic: 'اللجنة الأولى', venueHall: 'القاعة 2', status: 'testing', averageSessionMinutes: 10, completedCount: 7, judgeIds: ['judge-g1'], currentParticipantId: 'now' };
const seed = (): Record<string, Record<string, unknown>> => ({
  [ROOT]: { competition: { status: 'live', ruleSet: { questionDurationMinutes: 8 } } },
  [`${ROOT}/committees/c1`]: { ...committee },
  [`${ROOT}/participants/now`]: { email: 'n@x.kw', fullName: 'سرّي', status: 'in_session', assignedCommitteeId: 'c1', queueNumber: 1, statusHistory: [{ status: 'in_queue', timestamp: '2026-12-10T08:00:00Z' }, { status: 'in_session', timestamp: '2026-12-10T08:54:00Z' }] },
  [`${ROOT}/participants/me`]: { email: 'me@x.kw', status: 'in_queue', assignedCommitteeId: 'c1', queueNumber: 3 },
  [`${ROOT}/participants/a`]: { email: 'a@x.kw', status: 'in_queue', assignedCommitteeId: 'c1', queueNumber: 2, score: 99 },
});
const members = (docs: Map<string, any>) => [...docs.entries()].filter(([k]) => k.startsWith(`${ROOT}/participants/`)).map(([k, v]) => ({ ...v, id: k.split('/').pop() }));
const set = (repo: ReturnType<typeof memoryRepo>, path: string, change: Record<string, unknown>) => repo.docs.set(path, { ...repo.docs.get(path)!, ...change });

test('judge: «7 من 10», waiting, session start; no name and no score', () => {
  const repo = memoryRepo(seed());
  const plan = planJudgeLivePush({ committee: { ...committee, id: 'c1' }, members: members(repo.docs), competition: { status: 'live' }, judgeKeys: ['judge-g1'], english: false, now: NOW })!;
  assert.equal(plan.event, 'update');
  assert.deepEqual([plan.state.done, plan.state.count, plan.state.total], [7, 2, 10]);
  assert.equal(plan.state.place, 'اللجنة الأولى');
  assert.equal(plan.state.startedAt, appleReferenceSeconds(Date.parse('2026-12-10T08:54:00Z')));
  for (const secret of ['سرّي', '@', 'score', '99']) assert.ok(!JSON.stringify(plan.state).includes(secret), secret);
});

test('judge: kept between two participants; ends when empty, paused, not live or off the committee', () => {
  const base = { committee: { ...committee, id: 'c1', currentParticipantId: '' }, competition: { status: 'live' }, judgeKeys: ['judge-g1'], english: false, now: NOW };
  const waiting = [{ id: 'a', status: 'in_queue' }];
  assert.equal(planJudgeLivePush({ ...base, members: waiting })!.event, 'update');
  assert.equal(planJudgeLivePush({ ...base, members: [] })!.event, 'end');
  assert.equal(planJudgeLivePush({ ...base, members: waiting, committee: { ...base.committee, status: 'paused' } })!.event, 'end');
  assert.equal(planJudgeLivePush({ ...base, members: waiting, competition: { status: 'completed' } })!.event, 'end');
  assert.equal(planJudgeLivePush({ ...base, members: waiting, judgeKeys: ['someone'] })!.event, 'end');
  assert.equal(planJudgeLivePush({ ...base, members: undefined }), null);
});

// MARK: - Phase 9: the judge's session pace (words about the judge's own session only, silent)

const pace = (over: Record<string, unknown>, members: any[], now = NOW) => planJudgeLivePush({
  committee: { ...committee, id: 'c1', ...over }, members, competition: { status: 'live' }, judgeKeys: ['judge-g1'], english: false, now,
})!;
const inSessionSince = (minutesAgo: number, now = NOW) => ({ id: 'now', status: 'in_session', statusHistory: [{ status: 'in_session', timestamp: new Date(now - minutesAgo * 60_000).toISOString() }] });

test('pace: the running session is over the usual time only past 1.5 times the average and 6 minutes', () => {
  const waiting = [{ id: 'a', status: 'in_queue' }];
  assert.equal(OVERRUN_FACTOR, 1.5); assert.equal(OVERRUN_MIN_MINUTES, 6);
  assert.equal(pace({}, [inSessionSince(14), ...waiting]).state.overrun, undefined, '14 < 15 minutes');
  assert.equal(pace({}, [inSessionSince(15), ...waiting]).state.overrun, true, '15 = 1.5 x 10');
  assert.equal(pace({ averageSessionMinutes: 2 }, [inSessionSince(5), ...waiting]).state.overrun, undefined, 'a short average still needs 6 minutes');
  assert.equal(pace({ averageSessionMinutes: 2 }, [inSessionSince(6), ...waiting]).state.overrun, true);
  assert.equal(pace({ averageSessionMinutes: 0 }, [inSessionSince(60), ...waiting]).state.overrun, undefined, 'no average, no judgement');
  // A call-in time that is missing or absurdly old is not evidence.
  assert.equal(pace({}, [{ id: 'now', status: 'in_session' }, ...waiting]).state.overrun, undefined);
  assert.equal(pace({}, [inSessionSince(4 * 60), ...waiting]).state.overrun, undefined);
  // Only ever `true` (absent otherwise), so a card of an older build sees nothing new.
  assert.ok(!('overrun' in pace({}, [inSessionSince(1), ...waiting]).state) && !('rest' in pace({}, [inSessionSince(1), ...waiting]).state));
});

test('pace: «a short break?» only between two participants, after every tenth finished session, with someone waiting', () => {
  const waiting = [{ id: 'a', status: 'in_queue' }];
  assert.equal(REST_EVERY, 10);
  const between = { currentParticipantId: '' };
  assert.equal(pace({ ...between, completedCount: 10 }, waiting).state.rest, true);
  assert.equal(pace({ ...between, completedCount: 20 }, waiting).state.rest, true);
  assert.equal(pace({ ...between, completedCount: 7 }, waiting).state.rest, undefined);
  assert.equal(pace({ ...between, completedCount: 10 }, []).event, 'end', 'nobody waiting: the card ends, no break is suggested');
  assert.equal(pace({ completedCount: 10 }, [inSessionSince(2), ...waiting]).state.rest, undefined, 'never during a session');
});

test('start alert text (queue and turn) carries only words, a count, the committee and the hall', () => {
  for (const english of [false, true]) {
    for (const state of [
      { kind: 'queue' as const, english, place: 'H', count: 2, done: 0, asOf: 0, committee: 'C' },
      { kind: 'session' as const, english, place: 'H', count: 0, done: 0, asOf: 0, committee: 'C' },
    ]) {
      const a = startAlert(state);
      const text = `${a.title} ${a.body}`;
      for (const banned of ['@', 'score', 'rank', 'result', 'name', 'code', 'نتيجة', 'اسم', 'رمز', 'درجة', 'الترتيب', 'تأهل']) assert.ok(!text.includes(banned), `${banned} in ${text}`);
      assert.equal(a.sound === true, state.kind === 'session', 'only the turn itself has a sound; a waiting card starts silently');
    }
  }
});

test('pace: no score, name or rank on the card, and no sound; the same card keeps its fingerprint until the pace changes', () => {
  const waiting = [{ id: 'a', status: 'in_queue', fullName: 'سرّي', score: 99 }];
  const calm = pace({}, [inSessionSince(5), ...waiting]);
  const late = pace({}, [inSessionSince(16), ...waiting]);
  assert.notEqual(calm.fingerprint, late.fingerprint);
  assert.equal(pace({}, [inSessionSince(5), ...waiting], NOW + 60_000).fingerprint, calm.fingerprint);
  for (const secret of ['سرّي', 'score', '99', 'rank']) assert.ok(!JSON.stringify(late.state).includes(secret), secret);
  assert.equal(liveRelevance(late.state), liveRelevance(calm.state));
});

test('pace: the server alone moves it (app closed, two devices): priority 5, no alert, once; a static two hours keeps a fresh reading and never repeats', async () => {
  const repo = memoryRepo(seed());
  set(repo, `${ROOT}/participants/now`, { statusHistory: [{ status: 'in_session', timestamp: new Date(NOW - 5 * 60_000).toISOString() }] });
  const { sender, sent } = fakeSender();
  let clock = NOW;
  const svc = createLiveActivityService({ repo, sender, now: () => clock, judgeKeys: uid => (uid === 'u-j' ? ['judge-g1'] : []) });
  const TOKEN2 = 'cd'.repeat(40), ACT2 = 'A1B2C3D4-0000-4000-8000-000000000002';
  await svc.register(judge, { activityId: ACT, token: TOKEN, role: 'judge', language: 'ar', v: '2' });
  await svc.register(judge, { activityId: ACT2, token: TOKEN2, role: 'judge', language: 'ar', v: '2' });
  await svc.tick();
  assert.equal(sent.length, 2, 'both devices');
  assert.ok(sent.every(u => u.contentState.overrun === undefined && !u.alert));
  // Ten minutes on, the same session is now over the usual time: both devices are told, silently, at priority 5.
  clock = NOW + 10 * 60_000;
  await svc.tick();
  const late = sent.slice(2);
  assert.equal(late.length, 2);
  for (const u of late) { assert.equal(u.contentState.overrun, true); assert.equal(u.alert, undefined); assert.equal(u.urgent, false); assert.equal(u.event, 'update'); }
  // Nothing changes for two hours: only heartbeats, each with a fresh reading time, and the flag stays; no alert ever.
  const before = sent.length;
  for (let m = 15; m <= 130; m += 5) { clock = NOW + m * 60_000; await svc.tick(); }
  const beats = sent.slice(before);
  assert.ok(beats.length > 0 && beats.length <= 2 * 30);
  for (const u of beats) { assert.equal(u.contentState.overrun, true); assert.equal(u.alert, undefined); assert.equal(u.urgent, false); }
  const asOfs = beats.filter(u => u.token === TOKEN).map(u => u.contentState.asOf);
  assert.deepEqual(asOfs, [...asOfs].sort((a, b) => a - b));
  assert.ok(asOfs[asOfs.length - 1] > appleReferenceSeconds(NOW + 100 * 60_000), 'the reading time keeps moving: never a frozen number shown as fresh');
});

test('judge: registers only on their own committee, and the server moves the card', async () => {
  const repo = memoryRepo(seed());
  const { sender, sent } = fakeSender();
  const svc = createLiveActivityService({ repo, sender, now: () => NOW, judgeKeys: uid => (uid === 'u-j' ? ['judge-g1'] : []) });
  await assert.rejects(svc.register({ ...judge, uid: 'u-nobody' }, { activityId: ACT, token: TOKEN, role: 'judge' }), (e: any) => e.status === 403);
  await svc.register(judge, { activityId: ACT, token: TOKEN, role: 'judge', language: 'ar', v: '2' });
  await svc.tick();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].contentState.kind, 'panel');
  assert.equal(sent[0].alert, undefined);
  set(repo, `${ROOT}/committees/c1`, { status: 'offline' });
  await svc.tick();
  assert.equal(sent[1].event, 'end');
});

test('turn: one strong alert at «تفضّل الآن», then «تم اختبارك» lingering; v1 apps never see the new kind', async () => {
  const repo = memoryRepo(seed());
  const { sender, sent } = fakeSender();
  const svc = createLiveActivityService({ repo, sender, now: () => NOW });
  await svc.register(me, { activityId: ACT, token: TOKEN, participantId: 'me', language: 'ar', v: '2' });
  await svc.tick();
  assert.equal(sent[0].alert, undefined);
  assert.equal(sent[0].contentState.committee, 'اللجنة الأولى');
  set(repo, `${ROOT}/participants/me`, { status: 'in_session' });
  await svc.tick();
  assert.deepEqual(sent[1].alert, { title: 'تفضّل الآن', body: 'اللجنة الأولى · القاعة 2', sound: true });
  assert.equal(sent[1].urgent, true);
  assert.equal(sent[1].relevance, 100);
  set(repo, `${ROOT}/participants/me`, { status: 'tested' });
  await svc.tick();
  assert.deepEqual([sent[2].event, sent[2].contentState.kind, sent[2].dismissAfterSeconds, sent[2].alert], ['end', 'done', 900, undefined]);
  const v1 = planQueueLivePush({ participant: { status: 'tested' }, committee, committeeQueue: null, competition: { status: 'live' }, english: false, now: NOW, lastKind: 'session' })!;
  assert.deepEqual([v1.event, v1.state.kind], ['end', 'session']);
  // A card that opens already inside the committee is not alerted.
  const repo2 = memoryRepo(seed());
  set(repo2, `${ROOT}/participants/me`, { status: 'in_session' });
  const second = fakeSender();
  const svc2 = createLiveActivityService({ repo: repo2, sender: second.sender, now: () => NOW });
  await svc2.register(me, { activityId: ACT, token: TOKEN, participantId: 'me', v: '2' });
  await svc2.tick();
  assert.equal(second.sent[0].alert, undefined);
});

test('heartbeat: an unchanged card is sent again after four minutes, priority 5, same expected time, no alert', async () => {
  let now = NOW;
  const repo = memoryRepo(seed());
  const { sender, sent } = fakeSender();
  const svc = createLiveActivityService({ repo, sender, now: () => now });
  await svc.register(me, { activityId: ACT, token: TOKEN, participantId: 'me', v: '2' });
  await svc.tick();
  now += 3 * 60_000; await svc.tick();
  assert.equal(sent.length, 1);
  now += 2 * 60_000;
  const report = await svc.tick();
  assert.equal(sent.length, 2);
  assert.equal(sent[1].urgent, false);
  assert.equal(sent[1].alert, undefined);
  assert.equal(sent[1].contentState.expected, sent[0].contentState.expected);
  assert.ok(sent[1].contentState.asOf > sent[0].contentState.asOf);
  assert.equal(report.alive, 1);
  now += 9 * 60 * 60_000;
  assert.equal((await svc.tick()).alive, 0, 'nothing is refreshed past eight hours');
});

const startBody = { token: TOKEN, deviceId: DEVICE, participantId: 'me', language: 'ar', os: '18' };
const change = { changes: [{ organizationId: 'org1', competitionId: 'comp1' }] };

test('remote start: only near the turn, once a day, with a claim that registers one card', async () => {
  const repo = memoryRepo(seed());
  for (let i = 0; i < 4; i++) repo.docs.set(`${ROOT}/participants/x${i}`, { status: 'in_queue', assignedCommitteeId: 'c1', queueNumber: 2 });
  const { sender, sent } = fakeSender();
  const svc = createLiveActivityService({ repo, sender, now: () => NOW });
  await assert.rejects(svc.registerStartToken(me, { ...startBody, participantId: 'a' }), (e: any) => e.status === 403);
  await svc.registerStartToken(me, startBody);
  await svc.tick(change);
  assert.equal(sent.length, 0, '5 before me: too early');
  for (let i = 0; i < 4; i++) repo.docs.delete(`${ROOT}/participants/x${i}`);
  await svc.tick(change);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].event, 'start');
  assert.equal(sent[0].contentState.count, 1);
  assert.deepEqual(sent[0].alert, startAlert(sent[0].contentState));
  assert.equal(sent[0].alert.sound, undefined, 'a waiting card starts without a sound');
  const attributes = sent[0].start.attributes;
  assert.equal(attributes.key, 'participant:me');
  assert.equal(sent[0].start.pushToken, true);
  await svc.tick(change);
  assert.equal(sent.length, 1, 'once');
  const started = { activityId: ACT, token: 'cd'.repeat(40), claim: attributes.claim, language: 'ar' };
  await assert.rejects(svc.registerStarted({ ...started, claim: 'x'.repeat(32) }), (e: any) => e.status === 403);
  await svc.registerStarted(started);
  await assert.rejects(svc.registerStarted({ ...started, activityId: 'FFFFFFFF-0000' }), (e: any) => e.status === 403);
  const row = (await repo.queryEquals(LIVE_COLLECTION, {}))[0];
  assert.deepEqual([row.data.uid, row.data.participantId, row.data.lastKind], ['u-me', 'me', 'queue']);
  set(repo, `${ROOT}/participants/me`, { status: 'in_session' });
  await svc.tick(change);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].alert.title, 'تفضّل الآن');
  await svc.purgeUser('u-me');
  for (const collection of [LIVE_COLLECTION, START_TOKEN_COLLECTION, CLAIM_COLLECTION]) assert.equal((await repo.queryEquals(collection, {})).length, 0, collection);
});

test('remote start: not after the app registered its own card (so «إخفاء» holds), and release needs the token', async () => {
  const repo = memoryRepo(seed());
  const { sender, sent } = fakeSender();
  const svc = createLiveActivityService({ repo, sender, now: () => NOW });
  await svc.registerStartToken(me, startBody);
  await svc.register(me, { activityId: ACT, token: TOKEN, participantId: 'me', deviceId: DEVICE, v: '2' });
  assert.equal((await repo.queryEquals(START_LEDGER_COLLECTION, {})).length, 1);
  await svc.release({ activityId: ACT, token: 'ef'.repeat(40) });
  assert.equal((await repo.queryEquals(LIVE_COLLECTION, {})).length, 1, 'a wrong token releases nothing');
  await svc.release({ activityId: ACT, token: TOKEN });
  assert.equal((await repo.queryEquals(LIVE_COLLECTION, {})).length, 0);
  await svc.tick(change);
  assert.equal(sent.length, 0);
  await svc.removeStartToken({ token: TOKEN });
  assert.equal((await repo.queryEquals(START_TOKEN_COLLECTION, {})).length, 0);
});

test('payload: start carries the attributes; alert and relevance only when given; long tokens accepted', () => {
  const aps = JSON.parse(liveActivityPayload({ event: 'start', contentState: {}, relevance: 80, alert: { title: 't', body: 'b' }, start: { attributesType: 'MizanLiveAttributes', attributes: { role: 'participant' }, pushToken: true } }, 10)).aps;
  assert.deepEqual([aps['attributes-type'], aps.attributes.role, aps['input-push-token'], aps['relevance-score'], aps.alert.sound], ['MizanLiveAttributes', 'participant', 1, 80, undefined]);
  assert.ok(APNS_TOKEN_PATTERN.test('a'.repeat(300)));
  assert.ok(liveRelevance({ kind: 'session', count: 0 }) > liveRelevance({ kind: 'queue', count: 0 }));
});

test('wake-ups: only the one service account for our own address; the changed competition; spacing; one booking per slot', async () => {
  const claims = { email: 'live@p.iam.gserviceaccount.com', email_verified: true, aud: 'https://mizan-x.run.app/api/live-activity/events' };
  const sa = 'live@p.iam.gserviceaccount.com';
  assert.ok(triggerClaimsAllowed(claims, sa, 'mizan-x.run.app|other.run.app'));
  assert.ok(!triggerClaimsAllowed({ ...claims, email: 'x@y' }, sa, 'mizan-x.run.app'));
  assert.ok(!triggerClaimsAllowed({ ...claims, aud: 'https://evil.example/' }, sa, 'mizan-x.run.app'));
  assert.ok(!triggerClaimsAllowed({ ...claims, email_verified: false }, sa, 'mizan-x.run.app'));
  assert.ok(!triggerClaimsAllowed(claims, '', 'mizan-x.run.app'));
  assert.deepEqual(changedCompetition('documents/organizations/org1/competitions/comp1/participants/p9'), { organizationId: 'org1', competitionId: 'comp1' });
  assert.equal(changedCompetition('documents/organizations/org1'), null);
  let runs = 0, clock = 0;
  const waits: number[] = [];
  const run = spacedRunner(async () => { runs++; }, 5000, () => clock, async ms => { waits.push(ms); clock += ms; });
  await Promise.all([run(), run(), run()]);
  await run();
  assert.equal(runs, 2);
  assert.deepEqual(waits, [5000]);
  const calls: any[] = [];
  const book = heartbeatBooker({
    env: () => ({ LIVE_HEARTBEAT_QUEUE: 'projects/p/locations/l/queues/q', LIVE_HEARTBEAT_URL: 'https://x.run.app/api/live-activity/heartbeat', LIVE_TRIGGER_SA: sa }),
    accessToken: async () => 't', now: () => NOW, fetcher: (async (url: string, init: any) => { calls.push([url, JSON.parse(init.body)]); return new Response('{}', { status: 409 }); }) as typeof fetch,
  });
  assert.equal(await book(), true);
  assert.equal(await book(), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].task.httpRequest.oidcToken.serviceAccountEmail, sa);
  assert.equal(await heartbeatBooker({ env: () => ({}), accessToken: async () => 't' })(), false);
});

test('page bridge: judge and start token shapes', async () => {
  assert.deepEqual(liveRegistrationFrom({ activityId: ACT, token: TOKEN, role: 'judge', v: '2', competitionId: 'comp1', name: 'x' }), { activityId: ACT, token: TOKEN, role: 'judge', language: 'ar', competitionId: 'comp1', v: '2' });
  assert.equal(liveStartTokenFrom({ ...startBody, deviceId: 'x' }), null);
  const posts: string[] = [];
  const win: any = {};
  installNativeLiveActivityBridge(async path => { posts.push(path); return {}; }, win);
  assert.equal(await win.__nativeLiveActivity.startToken(startBody), true);
  assert.deepEqual(posts, ['/api/live-activity/start-token']);
});

/** One file both sides read: the server writes it here, apple/NativeTests decodes it into `MizanLiveState`. */
test('contract: the states the server sends are the ones committed for Swift', () => {
  const repo = memoryRepo(seed());
  const live = { status: 'live' };
  const input = { committee: { ...committee, id: 'c1' }, competition: live, english: false, now: NOW, v2: true };
  const queue = members(repo.docs).filter(p => p.status === 'in_queue');
  const states = {
    queue: planQueueLivePush({ ...input, participant: queue.find(p => p.id === 'me')!, committeeQueue: queue })!.state,
    session: planQueueLivePush({ ...input, participant: { status: 'in_session' }, committeeQueue: null })!.state,
    done: planQueueLivePush({ ...input, participant: { status: 'tested' }, committeeQueue: null, lastKind: 'session' })!.state,
    panel: planJudgeLivePush({ committee: input.committee, members: members(repo.docs), competition: live, judgeKeys: ['judge-g1'], english: false, now: NOW })!.state,
    panelOverrun: pace({}, [inSessionSince(16), { id: 'a', status: 'in_queue' }]).state,
    panelRest: pace({ currentParticipantId: '', completedCount: 10 }, [{ id: 'a', status: 'in_queue' }]).state,
  };
  const path = new URL('../apple/NativeTests/Tests/NativeCoreTests/live-activity-states.json', import.meta.url);
  const text = JSON.stringify(states, null, 2) + '\n';
  if (process.env.UPDATE_CONTRACT) writeFileSync(path, text);
  assert.equal(readFileSync(path, 'utf8'), text);
});

test('a burst of events: one request waits for the run, the other ninety-nine return at once', async () => {
  let runs = 0, clock = 0;
  const run = spacedRunner(async () => { runs++; }, 20_000, () => clock, async ms => { clock += ms; });
  const joined = Array.from({ length: 100 }, () => run.join());
  assert.equal(joined.filter(j => j.owner).length, 1);
  await Promise.all(joined.map(j => j.done));
  assert.equal(runs, 1);
  // The next burst, after the run, again has exactly one owner, 20 s later.
  const next = Array.from({ length: 100 }, () => run.join());
  assert.equal(next.filter(j => j.owner).length, 1);
  await Promise.all(next.map(j => j.done));
  assert.equal(runs, 2);
  assert.equal(clock, 20_000);
});

test('events look only at the changed competition; the heartbeat looks at all; registering books a heartbeat', async () => {
  const docs = seed();
  docs['organizations/org1/competitions/comp2'] = { competition: { status: 'live' } };
  docs[`${LIVE_COLLECTION}/other`] = { uid: 'u2', token: TOKEN, organizationId: 'org1', competitionId: 'comp2', participantId: 'zz', createdAt: new Date(NOW).toISOString(), emailHash: 'x', language: 'ar' };
  const repo = memoryRepo(docs);
  let booked = 0;
  const { sender, sent } = fakeSender();
  const svc = createLiveActivityService({ repo, sender, now: () => NOW, onRegistered: () => { booked++; } });
  await svc.register(me, { activityId: ACT, token: TOKEN, participantId: 'me', v: '2' });
  assert.equal(booked, 1);
  await svc.tick({ changes: [{ organizationId: 'org1', competitionId: 'comp1' }], only: true });
  assert.deepEqual(sent.map(s => s.token), [TOKEN]);
  assert.equal(repo.docs.has(`${LIVE_COLLECTION}/other`), true, 'comp2 card not read');
  await svc.tick();
  assert.equal(sent.length, 2, 'a full look reaches comp2 (its participant is gone, so it ends)');
});

test('a failing sweep and a failing run answer 503 and raise no unhandled rejection', async () => {
  const seen: unknown[] = [];
  const onUnhandled = (reason: unknown) => seen.push(reason);
  process.on('unhandledRejection', onUnhandled);
  try {
    const run = spacedRunner(async () => { throw new Error('run failed'); }, 0);
    const answer = await handleLiveWake({ heartbeat: true, join: () => run.join(), sweep: async () => { throw new Error('sweep failed'); }, log: () => undefined });
    assert.equal(answer, 503);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(seen, []);
    // A joiner that is not the owner returns 204 at once, even if the run will fail.
    const run2 = spacedRunner(async () => { throw new Error('run failed'); }, 0);
    const owner = run2.join();
    owner.done.catch(() => undefined);
    assert.equal(await handleLiveWake({ heartbeat: false, join: () => run2.join(), sweep: async () => undefined }), 204);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(seen, []);
  } finally { process.off('unhandledRejection', onUnhandled); }
});
