import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { createWidgets, urgentReading, type WidgetAccess } from '../server/widget-reading';
import type { LiveRepo } from '../server/live-activity-push';
import { createTickCache } from '../server/tick-cache';
import { widgetEnrollmentFrom } from '../src/native/nativeWidget';
import { enrollGlance, watchGlanceAccount } from '../src/native/androidWidgets';
import { readFileSync } from 'node:fs';

const ROOT = 'organizations/o1/competitions/c1';
const key = () => Buffer.from(randomBytes(32)).toString('hex');

function memory() {
  const docs = new Map<string, Record<string, any>>();
  const repo: LiveRepo = {
    get: async (p) => (docs.has(p) ? structuredClone(docs.get(p)!) : null),
    commitAtomically: async ({ upserts = [], deletes = [] }) => { for (const u of upserts) docs.set(u.path, structuredClone(u.data)); for (const d of deletes) docs.delete(d); },
    createAtomically: async (list) => { for (const d of list) docs.set(d.path, d.data); },
    delete: async (p) => { docs.delete(p); },
    queryEquals: async (collection, equals) => [...docs].filter(([p, d]) => p.startsWith(`${collection}/`) && !p.slice(collection.length + 1).includes('/')
      && Object.entries(equals).every(([k, v]) => d[k] === v)).map(([path, data]) => ({ path, data: structuredClone(data) })),
    patchFields: async (p, fields) => { if (!docs.has(p)) throw new Error('FIRESTORE_NOT_FOUND'); Object.assign(docs.get(p)!, fields); },
  };
  return { docs, repo };
}

function world() {
  const { docs, repo } = memory();
  docs.set(ROOT, { competition: { status: 'live', nameArabic: 'مسابقة القرآن', currentDay: 2, totalDays: 4, startDate: '2027-01-12', venueName: 'المسجد الكبير' } });
  docs.set(`${ROOT}/committees/k1`, { nameArabic: 'اللجنة الثانية', venueHall: 'القاعة أ', status: 'testing', completedCount: 7, averageSessionMinutes: 8, judgeIds: ['judge1'] });
  const person = (id: string, order: number, extra: Record<string, unknown> = {}) => docs.set(`${ROOT}/participants/${id}`, {
    fullNameArabic: 'سالم المطيري', email: `${id}@x.kw`, code: `MZ-${id}`, queueNumber: 40 + order, queueOrderKey: order,
    assignedCommitteeId: 'k1', status: 'in_queue', finalScore: 93.5, ...extra,
  });
  person('p1', 1); person('p2', 2); person('p3', 3); person('p4', 4);
  const grants = { roles: new Map<string, string>(), held: new Map<string, { role: string; organizationId: string } | null>() };
  const access: WidgetAccess = {
    roleNow: (uid, scope) => grants.roles.get(uid) ?? scope.role,
    grantFor: (uid, competitionId) => grants.held.get(`${uid}/${competitionId}`),
  };
  const reads = { count: 0 };
  const counted: LiveRepo = {
    ...repo,
    get: async (p) => { if (p.startsWith(ROOT)) reads.count++; return repo.get(p); },
    queryEquals: async (c, e, l, a) => { if (c.startsWith(ROOT)) reads.count++; return repo.queryEquals(c, e, l, a); },
  };
  const cache = createTickCache(counted);
  /** What the Live Activity tick reads for a committee with a card on it. */
  const tick_ = async () => {
    cache.drop(ROOT);
    await cache.repo.get(ROOT);
    await cache.repo.get(`${ROOT}/committees/k1`);
    for (const id of ['p1', 'p2', 'p3', 'p4']) await cache.repo.get(`${ROOT}/participants/${id}`);
    await cache.repo.queryEquals(`${ROOT}/participants`, { assignedCommitteeId: 'k1', status: 'in_queue' }, 400);
  };
  const sent: Array<[string, string]> = [];
  const nudged: string[] = [];
  let clock = Date.parse('2027-01-13T08:00:00Z');
  const widgets = createWidgets({ repo: counted, cache, access, env: {}, now: () => clock, sendFcm: async (token) => { nudged.push(token); return { sent: true }; }, send: async (kind, token) => { sent.push([kind, token]); return { sent: true }; } });
  const identity = (uid: string, role: string, email?: string) => ({ uid, role, email, organizationId: 'o1', competitionId: 'c1' });
  return { docs, widgets, sent, nudged, grants, identity, reads, load: tick_, tick: (ms: number) => { clock += ms; } };
}
const body = (extra: Record<string, unknown> = {}) => ({ key: key(), deviceId: 'device-0001', language: 'ar', ...extra });

test('a participant reads their own turn and nothing about a person, number or score', async () => {
  const w = world();
  const b = body({ participantId: 'p4' });
  assert.equal((await w.widgets.enroll(w.identity('u4', 'participant', 'p4@x.kw'), b)).status, 200);
  await w.load();
  const answer = await w.widgets.snapshot(b.key, {});
  const reading = (answer.body as any).reading;
  assert.equal(reading.phase, 'queue');
  assert.equal(reading.ahead, 3);
  assert.equal(reading.committee, 'اللجنة الثانية');
  assert.equal(reading.expectedAt % 300, 0);
  const text = JSON.stringify(answer.body);
  for (const banned of ['سالم', 'MZ-', '93.5', '@x.kw', 'p4', 'score', 'rank', 'queueNumber', '44']) {
    assert.ok(!text.replace(/"hash":"[a-f0-9]+"|"expectedAt":\d+/g, '').includes(banned), banned);
  }
});

test('a key opens only its own person, and a stranger gets none', async () => {
  const w = world();
  assert.equal((await w.widgets.enroll(w.identity('u1', 'participant', 'p1@x.kw'), body({ participantId: 'p2' }))).status, 403);
  const b = body({ participantId: 'p1' });
  await w.widgets.enroll(w.identity('u1', 'participant', 'p1@x.kw'), b);
  await w.load();
  assert.equal((await w.widgets.enroll(w.identity('u2', 'participant', 'p2@x.kw'), { ...body({ participantId: 'p2' }), key: b.key })).status, 403);
  assert.equal((await w.widgets.snapshot(key(), {})).status, 401);
  // The document now carries someone else: the key dies.
  w.docs.get(`${ROOT}/participants/p1`)!.email = 'other@x.kw';
  await w.load();
  assert.equal((await w.widgets.snapshot(b.key, {})).status, 401);
});

test('a withdrawn key and a deleted account are refused', async () => {
  const w = world();
  const one = body({ participantId: 'p1' }), two = body({ participantId: 'p1', deviceId: 'device-0002' });
  await w.widgets.enroll(w.identity('u1', 'participant', 'p1@x.kw'), one);
  await w.widgets.enroll(w.identity('u1', 'participant', 'p1@x.kw'), two);
  await w.load();
  await w.widgets.revoke(one.key);
  assert.equal((await w.widgets.snapshot(one.key, {})).status, 401);
  assert.equal((await w.widgets.snapshot(two.key, {})).status, 200);
  await w.widgets.revokeOwner('u1');
  assert.equal((await w.widgets.snapshot(two.key, {})).status, 401);
});

test('a snapshot reads nothing of the competition: what the tick has not loaded is not answered', async () => {
  const w = world();
  const b = body({ participantId: 'p4' });
  await w.widgets.enroll(w.identity('u4', 'participant', 'p4@x.kw'), b);
  const enrolled = w.reads.count;
  assert.equal(enrolled, 1);
  assert.equal((await w.widgets.snapshot(b.key, {})).status, 503);
  assert.equal(w.reads.count, enrolled);
  await w.load();
  const after = w.reads.count;
  assert.equal((await w.widgets.snapshot(b.key, {})).status, 200);
  assert.equal(w.reads.count, after);
});

test('the grant of the competition asked for decides, and judges and managers get no key', async () => {
  const w = world();
  assert.equal((await w.widgets.enroll(w.identity('judge1', 'judge'), body({ participantId: 'p1' }))).status, 403);
  // The token names another role; the grant in this competition is a participant's.
  w.grants.held.set('u1/c1', { role: 'participant', organizationId: 'o1' });
  const b = body({ participantId: 'p1', competitionId: 'c1' });
  assert.equal((await w.widgets.enroll({ ...w.identity('u1', 'comp_admin', 'p1@x.kw'), competitionId: 'other' }, b)).status, 200);
  w.grants.held.set('u1/c9', null);
  assert.equal((await w.widgets.enroll(w.identity('u1', 'participant', 'p1@x.kw'), body({ participantId: 'p1', competitionId: 'c9' }))).status, 403);
  // Withdrawn: the next request stops, loaded or not.
  w.grants.roles.set('u1', '');
  assert.equal((await w.widgets.snapshot(b.key, {})).status, 401);
});

test('only a changed reading wakes a phone, at most once in fifteen minutes unless the turn is near', async () => {
  const w = world();
  const b = body({ participantId: 'p4' });
  await w.widgets.enroll(w.identity('u4', 'participant', 'p4@x.kw'), b);
  const token = 'a'.repeat(64);
  await w.load();
  await w.widgets.snapshot(b.key, { push: token });
  const change = [{ organizationId: 'o1', competitionId: 'c1' }];
  await w.widgets.changed(change);
  assert.equal(w.sent.length, 0);
  w.docs.get(`${ROOT}/participants/p1`)!.status = 'tested';
  await w.load();
  await w.widgets.changed(change);
  assert.deepEqual(w.sent, [['widgets', token]]);
  // Two ahead is a near turn: it does not wait.
  w.tick(60_000);
  w.docs.get(`${ROOT}/participants/p2`)!.status = 'tested';
  await w.load();
  await w.widgets.changed(change);
  assert.equal(w.sent.length, 2);
  await w.widgets.changed([{ organizationId: 'o1', competitionId: 'other' }]);
  assert.equal(w.sent.length, 2);
});

test('urgency, the kill switch and the page bridge', async () => {
  assert.ok(urgentReading({ english: false, role: 'participant', phase: 'session', competition: '' }));
  assert.ok(!urgentReading({ english: false, role: 'participant', phase: 'queue', competition: '', ahead: 5 }));
  const { repo } = memory();
  const off = createWidgets({ repo, cache: createTickCache(repo), env: { WIDGET_GLANCE: 'off' }, send: async () => ({ sent: true }), access: { roleNow: () => '', grantFor: () => undefined } });
  assert.equal((await off.snapshot(key(), {})).status, 503);
  const input = { account: 'a', key: 'f'.repeat(64), deviceId: 'device-0001', language: 'en', participantId: 'p1' };
  assert.ok(widgetEnrollmentFrom(input, 'a'));
  assert.equal(widgetEnrollmentFrom(input, 'b'), null);
});

test('an Android widget is nudged over FCM, and its sample reading is the shape the server builds', async () => {
  const w = world();
  const b = body({ participantId: 'p4' });
  await w.widgets.enroll(w.identity('u4', 'participant', 'p4@x.kw'), b);
  const fcm = 'f'.repeat(152);
  // Not loaded yet: the token is still kept.
  assert.equal((await w.widgets.snapshot(b.key, { fcm })).status, 503);
  await w.load();
  const reading = ((await w.widgets.snapshot(b.key, { fcm })).body as any).reading;
  const fixture = JSON.parse(readFileSync('tests/fixtures/mizan-glance-reading.json', 'utf8'));
  for (const name of Object.keys(fixture)) if (name !== 'startDate') assert.ok(name in reading, name);
  w.docs.get(`${ROOT}/participants/p1`)!.status = 'tested';
  await w.load();
  await w.widgets.changed([{ organizationId: 'o1', competitionId: 'c1' }]);
  assert.deepEqual(w.nudged, [fcm]);
  assert.equal(w.sent.length, 0);
});

test('the Android page gives the key only for the account signed in, and wipes it on a switch or sign-out', async () => {
  const calls: string[] = [];
  const glance = { enroll: async (o: any) => { calls.push(`enroll ${o.owner} ${o.proof.participantId}`); }, clear: async () => { calls.push('clear'); } };
  let next: (user: { uid: string } | null) => void = () => {};
  watchGlanceAccount((listener) => { next = listener; return () => {}; }, glance);
  const auth = { currentUser: { uid: 'a', getIdToken: async () => 't' } };
  next(auth.currentUser);
  await enrollGlance(auth, 'a', { participantId: 'p1' }, glance);
  await enrollGlance(auth, 'b', { participantId: 'p2' }, glance);
  next({ uid: 'b' });
  next(null);
  assert.deepEqual(calls, ['enroll a p1', 'clear', 'clear']);
});
