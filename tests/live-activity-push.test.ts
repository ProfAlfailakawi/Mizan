/**
 * بطاقة «دورك في الطابور» من الخادم: القرار (ما يُرسل ومتى)، الحمولة الصامتة، إثبات الملكية عند التسجيل،
 * والدورة الدورية بمخزن ومُرسِل محاكَيين (لا شبكة ولا Firestore).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { generateKeyPairSync } from 'node:crypto';
import express from 'express';
import { createApnsSender, liveActivityPayload, type ApnsClientLike, type ApnsSender } from '../server/apns-push';
import { createAndroidLiveFcmSender, mizanAndroidLiveData, type AndroidLiveFcmMessage } from '../server/live-activity-fcm';
import {
  LIVE_COLLECTION, LIVE_PAGE_SIZE, LIVE_REGISTRATION_TTL_MS, MAX_LIVE_ACTIVITIES_PER_USER, registerLiveActivityRoutes, LiveActivityError, appleReferenceSeconds,
  createLiveActivityService, planQueueLivePush, MANAGER_REFRESH_MS, type LiveRepo,
} from '../server/live-activity-push';
import { planManagerLivePush } from '../server/live-activity-plan';
import { installNativeLiveActivityBridge, liveRegistrationFrom } from '../src/native/nativeLiveActivity';

const NOW = Date.parse('2026-12-10T09:00:00Z');
const TOKEN = 'ab'.repeat(40);
const ACT = 'A1B2C3D4-0000-4000-8000-000000000001';
const ROOT = 'organizations/org1/competitions/comp1';

const committee = { id: 'c1', venueHall: 'القاعة 2', status: 'testing', averageSessionMinutes: 10 };
const p = (id: string, n: number, extra: Record<string, unknown> = {}) => ({ id, status: 'in_queue', assignedCommitteeId: 'c1', queueNumber: n, ...extra });

// MARK: - The decision

test('queue: count before me, hall, expected time; nothing about anyone else', () => {
  const plan = planQueueLivePush({
    participant: p('me', 3, { email: 'me@x.kw', fullName: 'سرّي' }), committee, committeeQueue: [p('a', 1), p('b', 2), p('me', 3), p('z', 9)],
    competition: { status: 'live' }, english: false, now: NOW,
  })!;
  assert.equal(plan.event, 'update');
  assert.equal(plan.state.kind, 'queue');
  assert.equal(plan.state.count, 2);
  assert.equal(plan.state.place, 'القاعة 2');
  assert.equal(plan.state.asOf, appleReferenceSeconds(NOW));
  // 2 ahead × 10 min + 55 % of the running session = 26 min.
  assert.equal(plan.state.expected, appleReferenceSeconds(NOW + 26 * 60_000));
  assert.deepEqual(Object.keys(plan.state).sort(), ['asOf', 'count', 'done', 'english', 'expected', 'kind', 'place']);
  assert.ok(!JSON.stringify(plan.state).includes('سرّي'));
  assert.ok(!JSON.stringify(plan.state).includes('@'));
});

test('the fingerprint ignores the clock: the same turn is not pushed again a minute later', () => {
  const input = { participant: p('me', 2), committee, committeeQueue: [p('a', 1), p('me', 2)], competition: { status: 'live' }, english: false };
  const a = planQueueLivePush({ ...input, now: NOW })!;
  const b = planQueueLivePush({ ...input, now: NOW + 60_000 })!;
  assert.equal(a.fingerprint, b.fingerprint);
  const c = planQueueLivePush({ ...input, committeeQueue: [p('me', 2)], now: NOW + 60_000 })!;
  assert.notEqual(a.fingerprint, c.fingerprint);
  assert.equal(c.state.count, 0);
});

test('in the committee: «دورك الآن»; over, paused, gone or someone else: end; a failed read: nothing', () => {
  const s = planQueueLivePush({ participant: p('me', 1, { status: 'in_session' }), committee, committeeQueue: null, competition: { status: 'live' }, english: true, now: NOW })!;
  assert.equal(s.event, 'update'); assert.equal(s.state.kind, 'session'); assert.equal(s.state.english, true);
  for (const status of ['completed', 'withdrawn', 'checked_in', 'absent']) {
    assert.equal(planQueueLivePush({ participant: p('me', 1, { status }), committee, committeeQueue: [], competition: { status: 'live' }, english: false, now: NOW })!.event, 'end');
  }
  assert.equal(planQueueLivePush({ participant: p('me', 1), committee, committeeQueue: [p('me', 1)], competition: { status: 'paused' }, english: false, now: NOW })!.event, 'end');
  assert.equal(planQueueLivePush({ participant: null, committee, committeeQueue: [], competition: null, english: false, now: NOW })!.event, 'end');
  assert.equal(planQueueLivePush({ participant: undefined, committee, committeeQueue: [], competition: null, english: false, now: NOW }), null);
  // Queue read failed, or raced a move (I am not in it yet): say nothing rather than «0 before you».
  assert.equal(planQueueLivePush({ participant: p('me', 1), committee, committeeQueue: null, competition: null, english: false, now: NOW }), null);
  assert.equal(planQueueLivePush({ participant: p('me', 1), committee, committeeQueue: [p('a', 1)], competition: null, english: false, now: NOW }), null);
});

// MARK: - The payload

test('ActivityKit payload is silent: no alert, no sound; stale and dismissal dates', () => {
  const update = JSON.parse(liveActivityPayload({ event: 'update', contentState: { kind: 'queue' }, staleSeconds: 1200 }, 1000));
  assert.deepEqual(update, { aps: { timestamp: 1000, event: 'update', 'content-state': { kind: 'queue' }, 'stale-date': 2200 } });
  const end = JSON.parse(liveActivityPayload({ event: 'end', contentState: { kind: 'session' } }, 1000));
  assert.equal(end.aps['dismissal-date'], 1000);
  for (const body of [update, end]) { assert.equal(body.aps.alert, undefined); assert.equal(body.aps.sound, undefined); }
});

test('Android FCM payload is data-only, privacy allowlisted, bounded and expires', () => {
  const plan = planQueueLivePush({
    participant: p('me', 3, { email: 'private@example.com', fullName: 'Secret Name' }), committee,
    committeeQueue: [p('a', 1), p('b', 2), p('me', 3)], competition: { status: 'live' }, english: false, now: NOW,
  })!;
  const data = mizanAndroidLiveData({ plan, uid: 'u-me', competitionId: 'comp1', participantId: 'me', now: NOW });
  assert.deepEqual(Object.keys(data).sort(), [
    'liveAction', 'liveCount', 'liveDone', 'liveEnglish', 'liveExpectedAt', 'liveExpiresAt', 'liveKey', 'liveKind',
    'liveOverrun', 'liveRest', 'liveStartedAt', 'liveTotal', 'liveVersion',
  ].sort());
  assert.equal(data.liveKind, 'queue');
  assert.equal(data.liveCount, '2');
  assert.equal(data.liveExpiresAt, String(NOW + plan.staleSeconds * 1000));
  assert.doesNotMatch(JSON.stringify(data), /private@example\.com|Secret Name|comp1|u-me/);

  const end = mizanAndroidLiveData({ plan: { ...plan, event: 'end', dismissAfterSeconds: 0 }, uid: 'u', competitionId: 'c', participantId: 'me', now: NOW });
  assert.equal(Number(end.liveExpiresAt), NOW + 60_000, 'end message remains actionable briefly');
});

test('Android FCM sender stays off until explicitly enabled and sends data-only messages', async () => {
  const sent: AndroidLiveFcmMessage[] = [];
  const env: Record<string, string | undefined> = { FIREBASE_PROJECT_ID: 'mizan-test' };
  const sender = createAndroidLiveFcmSender({ env: () => env, send: async message => { sent.push(message); return 'message-id'; } });
  assert.equal(sender.configured(), false);
  assert.deepEqual(await sender.send({ token: 't'.repeat(80), data: { liveVersion: '1' }, android: { priority: 'high', ttl: 30_000, collapseKey: 'mizan-live' } }), { ok: false });
  env.MIZAN_ANDROID_LIVE_FCM = '1';
  assert.equal(sender.configured(), true);
  assert.deepEqual(await sender.send({ token: 't'.repeat(80), data: { liveVersion: '1' }, android: { priority: 'high', ttl: 30_000, collapseKey: 'mizan-live' } }), { ok: true });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].data, { liveVersion: '1' });
});

test('sender: liveactivity push type and topic', async () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const env = { APNS_KEY_P8: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), APNS_KEY_ID: 'K', APNS_TEAM_ID: 'T', APNS_TOPIC: 'com.dralfailakawi.mizan' };
  const headers: Record<string, string>[] = [];
  const connect = (): ApnsClientLike => {
    const client = new EventEmitter() as any;
    client.request = (h: Record<string, string>) => {
      headers.push(h);
      const req = new EventEmitter() as any;
      req.setEncoding = () => undefined;
      req.end = () => setImmediate(() => { req.emit('response', { ':status': 200 }); req.emit('end'); });
      return req;
    };
    client.close = () => undefined;
    return client;
  };
  const r = await createApnsSender({ env: () => env, connect }).sendLiveActivity(TOKEN, { event: 'update', contentState: {} });
  assert.equal(r.ok, true);
  assert.equal(headers[0]['apns-push-type'], 'liveactivity');
  assert.equal(headers[0]['apns-topic'], 'com.dralfailakawi.mizan.push-type.liveactivity');
});

// MARK: - Registration and the periodic look

function memoryRepo(seed: Record<string, Record<string, unknown>> = {}) {
  const docs = new Map(Object.entries(seed));
  // Like Firestore's update time: every write to a document gives it a new version.
  const versions = new Map<string, number>();
  const touch = (path: string) => versions.set(path, (versions.get(path) ?? 0) + 1);
  const repo: LiveRepo & { docs: typeof docs; failGet?: boolean } = {
    docs,
    async get(path) { if (repo.failGet) throw new Error('FIRESTORE_UNAVAILABLE'); return docs.get(path) ?? null; },
    async createAtomically(documents) {
      if (documents.some(d => docs.has(d.path))) throw new Error('FIRESTORE_CONFLICT');
      for (const d of documents) { docs.set(d.path, d.data); touch(d.path); }
    },
    async commitAtomically({ upserts = [], deletes = [] }) { for (const u of upserts) { docs.set(u.path, u.data); touch(u.path); } for (const d of deletes) docs.delete(d); },
    async delete(path) { docs.delete(path); },
    async patchFields(path, fields, ifVersion) {
      const current = docs.get(path);
      if (!current) throw new Error('FIRESTORE_NOT_FOUND');
      if (ifVersion !== undefined && ifVersion !== String(versions.get(path) ?? 0)) throw new Error('FIRESTORE_CONFLICT');
      docs.set(path, { ...current, ...fields });
      touch(path);
    },
    async queryEquals(collection, equals, limit = 500, after) {
      const out: { path: string; data: Record<string, unknown>; version?: string }[] = [];
      for (const path of [...docs.keys()].sort()) {
        const data = docs.get(path)!;
        const parent = path.split('/').slice(0, -1).join('/');
        if (parent !== collection || (after !== undefined && path <= after)) continue;
        if (Object.entries(equals).every(([k, v]) => data[k] === v)) out.push({ path, data, version: String(versions.get(path) ?? 0) });
      }
      return out.slice(0, limit);
    },
  };
  return repo;
}

function fakeSender(answer: () => { ok: boolean; gone?: boolean } = () => ({ ok: true })) {
  const sent: { token: string; event: string; state: any }[] = [];
  const sender = {
    configured: () => true,
    send: async () => ({ ok: true, gone: false, status: 200 }),
    sendLiveActivity: async (token: string, u: any) => { sent.push({ token, event: u.event, state: u.contentState }); const a = answer(); return { ok: a.ok, gone: !!a.gone, status: a.ok ? 200 : 410 }; },
  } as unknown as ApnsSender;
  return { sender, sent };
}

const seed = () => ({
  [ROOT]: { competition: { status: 'live', ruleSet: { questionDurationMinutes: 8 } } },
  [`${ROOT}/committees/c1`]: { venueHall: 'القاعة 2', status: 'testing', averageSessionMinutes: 10 },
  [`${ROOT}/participants/me`]: { email: 'Me@X.kw', status: 'in_queue', assignedCommitteeId: 'c1', queueNumber: 3 },
  [`${ROOT}/participants/a`]: { email: 'a@x.kw', status: 'in_queue', assignedCommitteeId: 'c1', queueNumber: 1 },
  [`${ROOT}/participants/other`]: { email: 'other@x.kw', status: 'in_queue', assignedCommitteeId: 'c1', queueNumber: 2 },
});
const me = { uid: 'u-me', email: 'me@x.kw', organizationId: 'org1', competitionId: 'comp1' };
const body = { activityId: ACT, token: TOKEN, participantId: 'me', language: 'ar' };

test('register: only the session owner\'s own participant document; one answer for wrong and missing', async () => {
  const repo = memoryRepo(seed());
  const svc = createLiveActivityService({ repo, sender: fakeSender().sender, now: () => NOW });
  await assert.rejects(svc.register(me, { ...body, participantId: 'other' }), (e: any) => e instanceof LiveActivityError && e.status === 403 && e.code === 'LIVE_ACTIVITY_NOT_YOURS');
  await assert.rejects(svc.register(me, { ...body, participantId: 'nobody' }), (e: any) => e.code === 'LIVE_ACTIVITY_NOT_YOURS');
  await assert.rejects(svc.register({ ...me, email: undefined }, body), (e: any) => e.code === 'LIVE_ACTIVITY_NOT_YOURS');
  await assert.rejects(svc.register(me, { ...body, token: 'nothex' }), (e: any) => e.status === 400);
  await assert.rejects(svc.register(me, { ...body, participantId: '../x' }), (e: any) => e.status === 400);
  await svc.register(me, body);
  const rows = await repo.queryEquals(LIVE_COLLECTION, { uid: 'u-me' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].data.participantId, 'me');
  assert.ok(!JSON.stringify(rows[0].data).includes('me@x.kw'), 'the email is kept only as a hash');
  // Another account cannot take over or remove the same activity.
  const intruder = { ...me, uid: 'u-other', email: 'other@x.kw' };
  await assert.rejects(svc.register(intruder, { ...body, participantId: 'other' }), (e: any) => e.code === 'LIVE_ACTIVITY_NOT_YOURS');
  assert.deepEqual(await svc.unregister(intruder, { activityId: ACT }), { ok: true, removed: 0 });
  assert.deepEqual(await svc.unregister(me, { activityId: ACT }), { ok: true, removed: 1 });
});

test('Android register: requires enabled FCM and an authenticated owner in an active queue state', async () => {
  const repo = memoryRepo(seed());
  const identity = { ...me, role: 'participant' };
  const androidSender = { configured: () => false, send: async () => ({ ok: true }) };
  const svc = createLiveActivityService({ repo, sender: fakeSender().sender, androidSender, now: () => NOW });
  const registration = { token: 'f'.repeat(120), deviceId: 'device-12345678901234567890', competitionId: 'comp1', participantId: 'me' };
  await assert.rejects(svc.registerAndroid(identity, registration), (e: any) => e.status === 503);
  androidSender.configured = () => true;
  await assert.rejects(svc.registerAndroid(identity, { ...registration, participantId: 'other' }), (e: any) => e.status === 403);
  await svc.registerAndroid(identity, registration);
  const rows = await repo.queryEquals(LIVE_COLLECTION, { uid: 'u-me' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].data.platform, 'android');
  assert.equal(rows[0].data.v, '2');
  assert.ok(!JSON.stringify(rows[0].data).includes('me@x.kw'));
  assert.deepEqual(await svc.unregisterAndroid(identity, { deviceId: registration.deviceId }), { ok: true, removed: 1 });
});

test('register: a few devices per person, the oldest gives way', async () => {
  let t = NOW;
  const repo = memoryRepo(seed());
  const svc = createLiveActivityService({ repo, sender: fakeSender().sender, now: () => (t += 1000) });
  for (let i = 0; i < MAX_LIVE_ACTIVITIES_PER_USER + 2; i++) await svc.register(me, { ...body, activityId: `A1B2C3D4-0000-4000-8000-00000000000${i}` });
  const rows = await repo.queryEquals(LIVE_COLLECTION, { uid: 'u-me' });
  assert.equal(rows.length, MAX_LIVE_ACTIVITIES_PER_USER);
  assert.ok(!rows.some(r => r.data.activityId === 'A1B2C3D4-0000-4000-8000-000000000000'));
  await svc.purgeUser('u-me');
  assert.equal((await repo.queryEquals(LIVE_COLLECTION, { uid: 'u-me' })).length, 0);
});

test('look: pushes a change once, then ends and forgets when the turn is over', async () => {
  let now = NOW;
  const repo = memoryRepo(seed());
  const { sender, sent } = fakeSender();
  const svc = createLiveActivityService({ repo, sender, now: () => now });
  await svc.register(me, body);
  await svc.tick();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].state.count, 2);
  now += 60_000; await svc.tick();
  assert.equal(sent.length, 1, 'same turn, nothing new');
  repo.docs.set(`${ROOT}/participants/a`, { ...repo.docs.get(`${ROOT}/participants/a`)!, status: 'in_session' });
  now += 60_000; await svc.tick();
  assert.equal(sent.length, 2); assert.equal(sent[1].state.count, 1);
  repo.docs.set(`${ROOT}/participants/me`, { ...repo.docs.get(`${ROOT}/participants/me`)!, status: 'completed' });
  now += 60_000; await svc.tick();
  assert.equal(sent[2].event, 'end');
  assert.equal((await repo.queryEquals(LIVE_COLLECTION, {})).length, 0);
});

test('look: two instances reading the same card at once send it once (the claim fails for the second)', async () => {
  const repo = memoryRepo(seed());
  const first = fakeSender(), second = fakeSender();
  const a = createLiveActivityService({ repo, sender: first.sender, now: () => NOW });
  const b = createLiveActivityService({ repo, sender: second.sender, now: () => NOW });
  await a.register(me, body);
  // Both ticks start before either finishes: every repo call is an await, so the two ticks interleave at microtask boundaries
  // and both read the row (same version) before either one's claim is written. The second claim then conflicts.
  const [ra, rb] = await Promise.all([a.tick(), b.tick()]);
  assert.equal(ra.conflicts + rb.conflicts, 1, 'the loser counts one conflict');
  assert.equal(first.sent.length + second.sent.length, 1, 'one push for one change, not one per instance');
  const [row] = await repo.queryEquals(LIVE_COLLECTION, {});
  assert.ok(row.data.lastFingerprint, 'the winner recorded what it sent');
});

test('look: a claim that fails for another reason is logged and counted, and nothing is sent', async () => {
  const repo = memoryRepo(seed());
  const { sender, sent } = fakeSender();
  const logs: string[] = [];
  const svc = createLiveActivityService({ repo, sender, now: () => NOW, log: m => logs.push(m) });
  await svc.register(me, body);
  repo.patchFields = async () => { throw new Error('FIRESTORE_PERMISSION_DENIED'); };
  const report = await svc.tick();
  assert.equal(sent.length, 0);
  assert.equal(report.claimFailed, 1);
  assert.equal(report.conflicts, 0);
  assert.ok(logs.some(l => l.includes('claim failed: FIRESTORE_PERMISSION_DENIED')));
  assert.ok(!logs.join('\n').includes(TOKEN), 'no token in the log');
});

test('look: a failed read pushes nothing; a dead token is forgotten; a re-assigned document ends the card', async () => {
  const repo = memoryRepo(seed());
  const dead = fakeSender(() => ({ ok: false, gone: true }));
  const svc = createLiveActivityService({ repo, sender: dead.sender, now: () => NOW, log: () => undefined });
  await svc.register(me, body);
  repo.failGet = true; await svc.tick(); repo.failGet = false;
  assert.equal(dead.sent.length, 0);
  await svc.tick();
  assert.equal(dead.sent.length, 1);
  assert.equal((await repo.queryEquals(LIVE_COLLECTION, {})).length, 0);

  const repo2 = memoryRepo(seed());
  const ok = fakeSender();
  const svc2 = createLiveActivityService({ repo: repo2, sender: ok.sender, now: () => NOW });
  await svc2.register(me, body);
  repo2.docs.set(`${ROOT}/participants/me`, { ...repo2.docs.get(`${ROOT}/participants/me`)!, email: 'someone@else.kw' });
  await svc2.tick();
  assert.equal(ok.sent[0].event, 'end');
});

test('look: nothing at all without APNs configuration', async () => {
  const repo = memoryRepo(seed());
  let reads = 0;
  const counting = { ...repo, queryEquals: async (...a: any[]) => { reads++; return (repo.queryEquals as any)(...a); } } as LiveRepo;
  const svc = createLiveActivityService({ repo: counting, sender: createApnsSender({ env: () => ({}) }), now: () => NOW });
  const r = await svc.tick();
  assert.equal(r.skipped, true); assert.equal(reads, 0);
});

// MARK: - The page bridge

test('page bridge: closed shape, posts with the page session, removable', async () => {
  assert.equal(liveRegistrationFrom({ ...body, token: 'x' }), null);
  assert.equal(liveRegistrationFrom({ ...body, participantId: 'a/b' }), null);
  assert.deepEqual(liveRegistrationFrom({ ...body, token: TOKEN.toUpperCase(), extra: 'ignored', language: 'en' }), { activityId: ACT, token: TOKEN, participantId: 'me', language: 'en' });
  const posts: [string, Record<string, unknown>][] = [];
  const win: any = {};
  const remove = installNativeLiveActivityBridge(async (path, b) => { posts.push([path, b]); return {}; }, win);
  assert.equal(await win.__nativeLiveActivity.register(body), true);
  assert.equal(await win.__nativeLiveActivity.register({ token: TOKEN }), false);
  assert.equal(await win.__nativeLiveActivity.unregister({ activityId: ACT }), true);
  assert.deepEqual(posts.map(x => x[0]), ['/api/live-activity/register', '/api/live-activity/unregister']);
  remove();
  assert.equal(win.__nativeLiveActivity, undefined);
});

test('look: a row removed meanwhile (unregister, account deletion) is never brought back nor pushed to', async () => {
  const repo = memoryRepo(seed());
  const { sender, sent } = fakeSender();
  const svc = createLiveActivityService({ repo, sender, now: () => NOW });
  await svc.register(me, body);
  const regPath = (await repo.queryEquals(LIVE_COLLECTION, {}))[0].path;
  // The account is deleted while the look is reading the participant.
  const get = repo.get.bind(repo);
  repo.get = async (path: string) => { if (path.endsWith('/participants/me')) await svc.purgeUser('u-me'); return get(path); };
  await svc.tick();
  assert.equal(sent.length, 0, 'no claim, no push');
  assert.equal(repo.docs.has(regPath), false, 'not resurrected');
});

test('look: a failed send after an unregister does not restore the row; a re-registered token is kept', async () => {
  const repo = memoryRepo(seed());
  let svc!: ReturnType<typeof createLiveActivityService>;
  const sender = {
    configured: () => true,
    send: async () => ({ ok: true, gone: false, status: 200 }),
    sendLiveActivity: async () => { await svc.unregister(me, { activityId: ACT }); return { ok: false, gone: false, status: 500 }; },
  } as unknown as ApnsSender;
  svc = createLiveActivityService({ repo, sender, now: () => NOW, log: () => undefined });
  await svc.register(me, body);
  const regPath = (await repo.queryEquals(LIVE_COLLECTION, {}))[0].path;
  await svc.tick();
  assert.equal(repo.docs.has(regPath), false);

  // Re-registered with a new token while a send to the old one fails: the new token stays.
  const repo2 = memoryRepo(seed());
  const NEW = 'cd'.repeat(40);
  let svc2!: ReturnType<typeof createLiveActivityService>;
  const sender2 = {
    configured: () => true,
    send: async () => ({ ok: true, gone: false, status: 200 }),
    sendLiveActivity: async () => { await svc2.register(me, { ...body, token: NEW }); return { ok: false, gone: false, status: 500 }; },
  } as unknown as ApnsSender;
  svc2 = createLiveActivityService({ repo: repo2, sender: sender2, now: () => NOW, log: () => undefined });
  await svc2.register(me, body);
  await svc2.tick();
  const row = (await repo2.queryEquals(LIVE_COLLECTION, {}))[0];
  assert.equal(row.data.token, NEW);
  assert.equal(row.data.uid, 'u-me');
});

test('look: pages through every registration, beyond one page', async () => {
  const docs = seed() as Record<string, Record<string, unknown>>;
  const total = LIVE_PAGE_SIZE + 7;
  for (let i = 0; i < total; i++) {
    docs[`${LIVE_COLLECTION}/${String(i).padStart(6, '0')}`] = { uid: `u${i}`, token: TOKEN, createdAt: '2020-01-01T00:00:00Z' };
  }
  const repo = memoryRepo(docs);
  const svc = createLiveActivityService({ repo, sender: fakeSender().sender, now: () => NOW });
  await svc.tick();
  assert.equal((await repo.queryEquals(LIVE_COLLECTION, {}, 10_000)).length, 0, 'every expired row was reached');
});

test('look: a registration past 12 hours ends its card (immediate dismissal) before it is forgotten', async () => {
  const docs = seed() as Record<string, Record<string, unknown>>;
  const old = new Date(NOW - LIVE_REGISTRATION_TTL_MS - 60_000).toISOString();
  docs[`${LIVE_COLLECTION}/expired`] = { uid: 'u-me', token: TOKEN, createdAt: old, language: 'en' };
  docs[`${LIVE_COLLECTION}/broken`] = { uid: 'u-x', token: 'not-a-token', createdAt: old };
  const repo = memoryRepo(docs);
  const sent: { token: string; u: any }[] = [];
  const sender = {
    configured: () => true,
    send: async () => ({ ok: true, gone: false, status: 200 }),
    sendLiveActivity: async (token: string, u: any) => { sent.push({ token, u }); return { ok: true, gone: false, status: 200 }; },
  } as unknown as ApnsSender;
  const svc = createLiveActivityService({ repo, sender, now: () => NOW });
  const report = await svc.tick();
  assert.equal(sent.length, 1, 'only the reachable token is told');
  assert.equal(sent[0].token, TOKEN);
  assert.equal(sent[0].u.event, 'end');
  assert.equal(sent[0].u.dismissAfterSeconds, 0);
  assert.equal(sent[0].u.contentState.english, true);
  assert.equal(report.ended, 1);
  assert.equal((await repo.queryEquals(LIVE_COLLECTION, {}, 100)).length, 0, 'both rows are gone');

  // A failed end still forgets the row: the card then only goes stale, as before.
  const docs2 = seed() as Record<string, Record<string, unknown>>;
  docs2[`${LIVE_COLLECTION}/expired`] = { uid: 'u-me', token: TOKEN, createdAt: old };
  const repo2 = memoryRepo(docs2);
  const failing = { ...sender, sendLiveActivity: async () => { throw new Error('network'); } } as unknown as ApnsSender;
  await createLiveActivityService({ repo: repo2, sender: failing, now: () => NOW, log: () => undefined }).tick();
  assert.equal((await repo2.queryEquals(LIVE_COLLECTION, {}, 100)).length, 0);
});

test('routes: disabled Android delivery stays off, but signed-in cleanup remains available', async () => {
  const repo = memoryRepo(seed());
  const svc = createLiveActivityService({
    repo, sender: createApnsSender({ env: () => ({}) }),
    androidSender: { configured: () => false, send: async () => ({ ok: true }) }, now: () => NOW,
  });
  const app = express(); app.use(express.json());
  const requireFollower = (req: any, _res: any, next: any) => { req.mizanIdentity = me; next(); };
  const pass = (_q: any, _s: any, n: any) => n();
  registerLiveActivityRoutes(app, { requireFollower, rateLimit: pass, openRateLimit: pass, service: () => svc });
  const server = app.listen(0);
  try {
    const port = (server.address() as any).port;
    const r = await fetch(`http://127.0.0.1:${port}/api/live-activity/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(r.status, 503);
    assert.equal((await r.json()).code, 'LIVE_ACTIVITY_NOT_CONFIGURED');
    const status = await fetch(`http://127.0.0.1:${port}/api/live-activity/android/status`);
    assert.deepEqual(await status.json(), { enabled: false });
    const unregister = await fetch(`http://127.0.0.1:${port}/api/live-activity/android/unregister`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceId: 'device-12345678901234567890' }),
    });
    assert.deepEqual(await unregister.json(), { ok: true, removed: 0 });
    assert.equal((await repo.queryEquals(LIVE_COLLECTION, {})).length, 0);
  } finally { server.close(); }
});

test('manager: only aggregate operational counts, no personal fields or invented progress', () => {
  const input = { competition: { status: 'live' }, english: false, now: NOW,
    participants: [{ status: 'tested', name: 'Private' }, { status: 'certified', email: 'secret@x.kw' },
      { status: 'in_queue' }, { status: 'in_session' }, { status: 'draft' }, { status: 'rejected' }, { status: 'approved' }],
    committees: [{ status: 'testing', name: 'Private committee' }, { status: 'paused' }, { status: 'ready' }] };
  const plan = planManagerLivePush(input)!;
  assert.deepEqual(plan.state, { kind: 'manager', english: false, place: '', count: 1, done: 2,
    total: 4, activePanels: 1, pausedPanels: 1, asOf: appleReferenceSeconds(NOW) });
  assert.doesNotMatch(JSON.stringify(plan), /Private|secret@/);
  assert.equal(planManagerLivePush({ ...input, participants: undefined }), null);
  assert.equal(planManagerLivePush({ ...input, committees: undefined }), null);
  assert.equal(planManagerLivePush({ ...input, competition: { status: 'paused' } })?.event, 'end');
  assert.equal(planManagerLivePush({ ...input, now: NOW + 60_000 })?.fingerprint, plan.fingerprint);
  const fcm = mizanAndroidLiveData({ plan, uid: 'secret-user', competitionId: 'secret-comp', now: NOW });
  assert.equal(fcm.liveActivePanels, '1'); assert.equal(fcm.livePausedPanels, '1');
  assert.doesNotMatch(JSON.stringify(fcm), /Private|secret/);
});

test('manager: scoped grant required at registration and rechecked before every push', async () => {
  const repo = memoryRepo(seed());
  const { sender, sent } = fakeSender();
  let allowed = true;
  const svc = createLiveActivityService({ repo, sender, now: () => NOW,
    managerAllowed: (uid, org, comp) => allowed && uid === 'manager' && org === 'org1' && comp === 'comp1' });
  const manager = { uid: 'manager', role: 'comp_admin', organizationId: 'org1', competitionId: 'comp1' };
  await assert.rejects(svc.register({ ...manager, competitionId: undefined }, { ...body, competitionId: 'comp1' }), (e: any) => e.status === 403);
  await assert.rejects(svc.register({ ...manager, organizationId: 'org2' }, body), (e: any) => e.status === 403);
  await assert.rejects(svc.register(manager, { ...body, competitionId: 'comp2' }), (e: any) => e.status === 403);
  await assert.rejects(svc.register(manager, { activityId: ACT, token: TOKEN }), (e: any) => e.status === 403);
  await svc.register(manager, { activityId: ACT, token: TOKEN, v: '3' });
  await svc.tick();
  assert.equal(sent[0].state.kind, 'manager');
  assert.equal(sent[0].state.count, 3);
  allowed = false;
  await svc.tick();
  assert.equal(sent[1].event, 'end');
  assert.equal((await repo.queryEquals(LIVE_COLLECTION, {})).length, 0);
});

test('manager: coalesces full scans and checks revocation even inside the refresh interval', async () => {
  const repo = memoryRepo(seed());
  const query = repo.queryEquals.bind(repo);
  let scans = 0, now = NOW, allowed = true;
  repo.queryEquals = async (...args) => {
    if (args[0] === `${ROOT}/participants` || args[0] === `${ROOT}/committees`) scans++;
    return query(...args);
  };
  const { sender, sent } = fakeSender();
  const svc = createLiveActivityService({ repo, sender, now: () => now, managerAllowed: () => allowed });
  const manager = { uid: 'manager', role: 'comp_admin', organizationId: 'org1', competitionId: 'comp1' };
  await svc.register(manager, { activityId: ACT, token: TOKEN, v: '3' });
  await svc.tick();
  assert.equal(scans, 2);
  now += 30_000;
  await svc.tick();
  assert.equal(scans, 2);
  now = NOW + MANAGER_REFRESH_MS;
  await svc.tick();
  assert.equal(scans, 4);
  allowed = false;
  now += 1_000;
  await svc.tick();
  assert.equal(scans, 4);
  assert.equal(sent.at(-1)?.event, 'end');
});
