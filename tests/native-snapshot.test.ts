import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNativeSnapshot, stageOfStatus, MAX_ROSTER, type SnapshotInput } from '../src/native/nativeSnapshot';
import { toNativeNotifications, NATIVE_DATA_ACTIONS } from '../src/native/nativeData';

const comp = { id: 'c1', organizationId: 'o1', name: 'Quran Cup', nameArabic: 'كأس القرآن', edition: '2027', status: 'live', startDate: '2027-03-01', endDate: '2027-03-03', venueName: 'القاعة الكبرى', totalRegistered: 3, totalApproved: 2, totalAttended: 1, currentDay: 1, totalDays: 3, categories: [{ id: 'k1', name: 'Hifz', nameArabic: 'الحفظ' }] };
const committees = [{ id: 'm1', competitionId: 'c1', code: 'C1', name: 'Panel 1', nameArabic: 'اللجنة الأولى', venueHall: 'قاعة 1', status: 'ready', judgeIds: ['j1'], headJudgeId: 'jh', assignedCategories: ['k1'], completedCount: 4, averageSessionMinutes: 7 }];
const parts = [
  { id: 'p1', competitionId: 'c1', code: 'A-101', fullName: 'Ali', fullNameArabic: 'علي', email: 'ali@x.test', phone: '123', nationalIdOrPassport: 'SECRET', status: 'in_queue', categoryId: 'k1', assignedCommitteeId: 'm1', queueNumber: 2, riwaya: 'حفص' },
  { id: 'p2', competitionId: 'c1', code: 'A-102', fullName: 'Omar', fullNameArabic: 'عمر', email: 'omar@x.test', status: 'tested', categoryId: 'k1', assignedCommitteeId: 'm1', queueNumber: 1 },
  { id: 'p3', competitionId: 'other', code: 'Z-1', fullName: 'Hidden', email: 'h@x.test', status: 'approved', categoryId: 'k1' },
];
const results = [
  { id: 'r1', competitionId: 'c1', participantId: 'p2', participantCode: 'A-102', participantNameArabic: 'عمر', participantName: 'Omar', finalScore: 96.5, rank: 1, status: 'published', categoryNameArabic: 'الحفظ' },
  { id: 'r2', competitionId: 'c1', participantId: 'p1', participantCode: 'A-101', participantNameArabic: 'علي', participantName: 'Ali', finalScore: 88, rank: 2, status: 'calculated', categoryNameArabic: 'الحفظ' },
];
const base = (over: Partial<SnapshotInput> = {}): SnapshotInput => ({
  ar: true, user: { id: 'u1', role: 'participant', email: 'ali@x.test', nameArabic: 'علي' }, competition: comp, competitions: [comp],
  participants: parts, committees, judges: [{ id: 'j1', userId: 'u-judge', assignedCommitteeId: 'm1' }], results, certificates: [],
  resultVisible: false, queueEstimate: { ahead: 1, estimatedWaitMinutes: 8, expectedTurnAt: '2027-03-01T10:00:00Z' }, stage: 3, ...over,
});

test('participant: own record only, queue shown, result held until the page allows it', () => {
  const s = buildNativeSnapshot(base());
  assert.equal(s.participant?.code, 'A-101');
  assert.equal(s.participant?.queue?.ahead, 1);
  assert.equal(s.participant?.committee?.hall, 'قاعة 1');
  assert.equal(s.participant?.result, undefined, 'a result the policy has not released never leaves the page');
  assert.equal(s.participant?.resultHeld, true);
  assert.equal(s.judge, undefined);
  assert.equal(s.admin, undefined);
});

test('participant: result appears only when the page says it is visible; no rank is published', () => {
  const s = buildNativeSnapshot(base({ resultVisible: true }));
  assert.equal(s.participant?.result?.score, 88);
  assert.equal('rank' in (s.participant?.result || {}), false);
});

test('snapshot never carries e-mail, phone or identity numbers', () => {
  for (const role of ['participant', 'judge', 'comp_admin', 'org_admin']) {
    const json = JSON.stringify(buildNativeSnapshot(base({ user: { id: 'u1', role, email: 'ali@x.test', nameArabic: 'علي' }, resultVisible: true })));
    assert.doesNotMatch(json, /ali@x\.test|omar@x\.test|SECRET|"phone"|nationalId/i, role);
  }
});

test('judge: committee and queue by access code only, no names and no scores', () => {
  const s = buildNativeSnapshot(base({ user: { id: 'u-judge', role: 'judge', nameArabic: 'محكّم' } }));
  assert.equal(s.judge?.committee?.code, 'C1');
  assert.deepEqual(s.judge?.queue.map(q => q.code), ['A-101']);
  const json = JSON.stringify(s.judge);
  assert.doesNotMatch(json, /علي|Ali|88|96\.5|score/i);
  assert.equal(s.participant, undefined);
  assert.equal(s.admin, undefined);
});

test('comp_admin: roster and only sealed or published scores', () => {
  const s = buildNativeSnapshot(base({ user: { id: 'a1', role: 'comp_admin', nameArabic: 'مدير' } }));
  assert.equal(s.admin?.total, 2);
  assert.equal(s.admin?.counts.in_queue, 1);
  assert.deepEqual(s.admin?.published.map(p => p.code), ['A-102']);
  assert.ok(!JSON.stringify(s.admin).includes('88'), 'a calculated score stays in the page');
  assert.deepEqual(s.admin?.results, { total: 2, sealed: 0, published: 1, pending: 1 });
  assert.equal(s.competitions[0].current, true);
});

test('platform-level admins get counts but no roster', () => {
  const s = buildNativeSnapshot(base({ user: { id: 's1', role: 'super_admin', nameArabic: 'م' } }));
  assert.equal(s.admin?.participants.length, 0);
  assert.equal(s.admin?.published.length, 0);
  assert.equal(s.admin?.total, 2);
});

test('other roles and other competitions leak nothing', () => {
  const s = buildNativeSnapshot(base({ user: { id: 'g1', role: 'guardian' } }));
  assert.equal(s.participant, undefined); assert.equal(s.judge, undefined); assert.equal(s.admin, undefined);
  const all = JSON.stringify(buildNativeSnapshot(base({ user: { id: 'a1', role: 'comp_admin' } })));
  assert.doesNotMatch(all, /Z-1|Hidden/);
});

test('roster is capped', () => {
  const many = Array.from({ length: MAX_ROSTER + 50 }, (_, i) => ({ id: 'x' + i, competitionId: 'c1', code: 'B-' + i, fullName: 'n' + i, status: 'approved', categoryId: 'k1' }));
  const s = buildNativeSnapshot(base({ user: { id: 'a1', role: 'comp_admin' }, participants: many }));
  assert.equal(s.admin?.participants.length, MAX_ROSTER);
  assert.equal(s.admin?.total, MAX_ROSTER + 50);
});

test('stage of status follows the participant dashboard', () => {
  assert.deepEqual(['submitted', 'approved', 'in_queue', 'in_session', 'tested'].map(stageOfStatus), [1, 2, 3, 4, 5]);
});

test('notifications are trimmed and the only native actions are the two read actions', () => {
  const n = toNativeNotifications([{ id: 'n1', title: 't', body: 'b'.repeat(2000), readAt: '2027-01-01', category: 'admin' }, { id: 'n2', title: 'u' }], 7);
  assert.equal(n.unread, 7);
  assert.equal(n.rows[0].body.length, 600);
  assert.equal(n.rows[0].read, true);
  assert.equal(n.rows[1].read, false);
  assert.deepEqual([...NATIVE_DATA_ACTIONS], ['markNotificationRead', 'markAllNotificationsRead']);
});

test('comp_admin: sealed list follows the official rank when every result has one, otherwise the access code (never an implied ranking)', () => {
  const mk = (id: string, code: string, score: number, rank?: number) => ({ id, competitionId: 'c1', participantId: id, participantCode: code, finalScore: score, rank, status: 'sealed' });
  const user = { id: 'a1', role: 'comp_admin', nameArabic: 'مدير' };
  const withRank = buildNativeSnapshot(base({ user, results: [mk('r1', 'A-2', 90, 2), mk('r2', 'A-1', 95, 1)] }));
  assert.deepEqual(withRank.admin?.published.map(p => p.code), ['A-1', 'A-2']);
  const noRank = buildNativeSnapshot(base({ user, results: [mk('r1', 'B-2', 99), mk('r2', 'B-1', 80)] }));
  assert.deepEqual(noRank.admin?.published.map(p => p.code), ['B-1', 'B-2'], 'no rank: ordered by code, not by score');
});
