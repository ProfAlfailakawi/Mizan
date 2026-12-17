import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { createWidgets, urgentReading, type WidgetAccess } from '../server/widget-reading';
import type { LiveRepo } from '../server/live-activity-push';
import { widgetEnrollmentFrom } from '../src/native/nativeWidget';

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
  const grants = { manager: true, roles: new Map<string, string>() };
  const access: WidgetAccess = {
    roleNow: (uid, scope) => grants.roles.get(uid) ?? scope.role,
    judgeKeys: (uid) => (grants.roles.get(uid) === 'none' ? [] : [uid]),
    managerAllowed: () => grants.manager,
  };
  const sent: Array<[string, string]> = [];
  let clock = Date.parse('2027-01-13T08:00:00Z');
  const widgets = createWidgets({ repo, access, env: {}, now: () => clock, send: async (kind, token) => { sent.push([kind, token]); return { sent: true }; } });
  const identity = (uid: string, role: string, email?: string) => ({ uid, role, email, organizationId: 'o1', competitionId: 'c1' });
  return { docs, widgets, sent, grants, identity, tick: (ms: number) => { clock += ms; } };
}
const body = (extra: Record<string, unknown> = {}) => ({ key: key(), deviceId: 'device-0001', language: 'ar', ...extra });

test('a participant reads their own turn and nothing about a person, number or score', async () => {
  const w = world();
  const b = body({ participantId: 'p4' });
  assert.equal((await w.widgets.enroll(w.identity('u4', 'participant', 'p4@x.kw'), b)).status, 200);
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
  assert.equal((await w.widgets.enroll(w.identity('u2', 'participant', 'p2@x.kw'), { ...body({ participantId: 'p2' }), key: b.key })).status, 403);
  assert.equal((await w.widgets.snapshot(key(), {})).status, 401);
  // The document now carries someone else: the key dies.
  w.docs.get(`${ROOT}/participants/p1`)!.email = 'other@x.kw';
  assert.equal((await w.widgets.snapshot(b.key, {})).status, 401);
});

test('a withdrawn key and a deleted account are refused', async () => {
  const w = world();
  const one = body({ participantId: 'p1' }), two = body({ participantId: 'p1', deviceId: 'device-0002' });
  await w.widgets.enroll(w.identity('u1', 'participant', 'p1@x.kw'), one);
  await w.widgets.enroll(w.identity('u1', 'participant', 'p1@x.kw'), two);
  await w.widgets.revoke(one.key);
  assert.equal((await w.widgets.snapshot(one.key, {})).status, 401);
  assert.equal((await w.widgets.snapshot(two.key, {})).status, 200);
  await w.widgets.revokeOwner('u1');
  assert.equal((await w.widgets.snapshot(two.key, {})).status, 401);
});

test('a judge reads the committee count; a manager stops at the next request once the grant is withdrawn', async () => {
  const w = world();
  const judge = body(), manager = body();
  await w.widgets.enroll(w.identity('judge1', 'judge'), judge);
  const panel = ((await w.widgets.snapshot(judge.key, {})).body as any).reading;
  assert.deepEqual([panel.phase, panel.done, panel.total, panel.waiting], ['panel', 7, 11, 4]);
  assert.equal((await w.widgets.enroll(w.identity('boss', 'comp_admin'), manager)).status, 200);
  const counts = ((await w.widgets.snapshot(manager.key, {})).body as any).reading;
  assert.deepEqual([counts.phase, counts.panels, counts.waiting], ['manager', 1, 4]);
  w.grants.manager = false;
  assert.equal((await w.widgets.snapshot(manager.key, {})).status, 401);
  assert.equal((await w.widgets.enroll(w.identity('boss', 'comp_admin'), body())).status, 403);
  w.grants.roles.set('judge1', 'none');
  assert.equal((await w.widgets.snapshot(judge.key, {})).status, 401);
});

test('only a changed reading wakes a phone, at most once in fifteen minutes unless the turn is near', async () => {
  const w = world();
  const b = body({ participantId: 'p4' });
  await w.widgets.enroll(w.identity('u4', 'participant', 'p4@x.kw'), b);
  const token = 'a'.repeat(64);
  await w.widgets.snapshot(b.key, { push: token });
  const change = [{ organizationId: 'o1', competitionId: 'c1' }];
  await w.widgets.changed(change);
  assert.equal(w.sent.length, 0);
  w.docs.get(`${ROOT}/participants/p1`)!.status = 'tested';
  await w.widgets.changed(change);
  assert.deepEqual(w.sent, [['widgets', token]]);
  // Two ahead is a near turn: it does not wait.
  w.tick(60_000);
  w.docs.get(`${ROOT}/participants/p2`)!.status = 'tested';
  await w.widgets.changed(change);
  assert.equal(w.sent.length, 2);
  await w.widgets.changed([{ organizationId: 'o1', competitionId: 'other' }]);
  assert.equal(w.sent.length, 2);
});

test('urgency, the kill switch and the page bridge', async () => {
  assert.ok(urgentReading({ english: false, role: 'participant', phase: 'session', competition: '' }));
  assert.ok(!urgentReading({ english: false, role: 'participant', phase: 'queue', competition: '', ahead: 5 }));
  const { repo } = memory();
  const off = createWidgets({ repo, env: { WIDGET_GLANCE: 'off' }, send: async () => ({ sent: true }), access: { roleNow: () => '', judgeKeys: () => [], managerAllowed: () => false } });
  assert.equal((await off.snapshot(key(), {})).status, 503);
  const input = { account: 'a', key: 'f'.repeat(64), deviceId: 'device-0001', language: 'en', participantId: 'p1' };
  assert.ok(widgetEnrollmentFrom(input, 'a'));
  assert.equal(widgetEnrollmentFrom(input, 'b'), null);
});
