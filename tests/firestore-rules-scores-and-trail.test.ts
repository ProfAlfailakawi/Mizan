import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {
  assertFails, assertSucceeds, initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, type Firestore } from 'firebase/firestore';

/*
 * قواعد الدرجات والتحكيم والتظلمات والسجلّ — على المحاكي.
 *
 * غُطّيت `participant_scopes` وحدها من تسعَ عشرةَ مجموعة في القواعد. وهذه الأربع تحمل
 * أثقل ما في المسابقة: درجةُ المحكّم، والنتيجةُ قبل إعلانها، وتظلّمُ متسابقٍ باسمه،
 * والسجلُّ الذي يُحتجّ به عند النزاع. وكانت قواعدها مكتوبةً ولم تُنفَّذ على خادمٍ قطّ —
 * والقاعدة لا تُقرأ، تُقيَّم.
 *
 * وما يُفحص هنا ليس «هل الصيغة صحيحة» بل ما تحميه القاعدة من الناس:
 *   · محكّمٌ لا يقرأ ورقة زميله ولا يكتب باسمه   (حياد التحكيم)
 *   · متسابقٌ لا يرى نتيجةً قبل إعلانها، ولا تظلّم غيره
 *   · محكّمٌ لا يكتب النتيجة النهائية — يرفع رأيه ويقرّر رئيسُ اللجنة
 *   · والسجلُّ لا يُعدَّل ولا يُحذف، وإلا فليس سجلًّا
 *
 * التشغيل: npm run qa:firestore-rules
 * وحين لا يعمل المحاكي تُتخطّى بنصٍّ صريح — لا تمرّ صامتةً موهمةً أنها فحصت.
 */

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const ORG = 'org-a', COMP = 'comp-a', OTHER_ORG = 'org-b', OTHER_COMP = 'comp-b', CLOSED = 'comp-closed';

const at = (collection: string, id: string, org = ORG, comp = COMP) =>
  `organizations/${org}/competitions/${comp}/${collection}/${id}`;

const stamped = (uploaderUid: string, extra: Record<string, unknown> = {}) => ({
  organizationId: ORG, competitionId: COMP, uploaderUid,
  createdAt: '2026-05-01T08:00:00.000Z', updatedAt: '2026-05-01T08:00:00.000Z', ...extra,
});

let env: RulesTestEnvironment | null = null;

const ctx = (role: string, uid: string, org = ORG, comp = COMP) =>
  env!.authenticatedContext(uid, { role, org_id: org, competition_id: comp }).firestore() as unknown as Firestore;

const asGod = (fn: (db: Firestore) => Promise<unknown>) =>
  env!.withSecurityRulesDisabled(c => fn(c.firestore() as unknown as Firestore) as Promise<void>);

test('firestore rules: الدرجات والتحكيم والتظلمات والسجلّ', { skip: HOST ? false : 'FIRESTORE_EMULATOR_HOST غير مضبوط — شغّل: npm run qa:firestore-rules' }, async (t) => {
  env = await initializeTestEnvironment({
    projectId: 'mizan-rules-test',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8'), host: HOST!.split(':')[0], port: Number(HOST!.split(':')[1]) },
  });
  t.after(async () => { await env?.cleanup(); });

  await asGod(async db => {
    for (const [org, comp] of [[ORG, COMP], [OTHER_ORG, OTHER_COMP]]) {
      await setDoc(doc(db, `organizations/${org}/competitions/${comp}`), { competition: { id: comp, status: 'active' } });
    }
    /* مسابقةٌ انتهت: الأرشيف لا يبقى مفتوحًا لمن كان يشتغل فيها. */
    await setDoc(doc(db, `organizations/${ORG}/competitions/${CLOSED}`), { competition: { id: CLOSED, status: 'completed' } });
  });

  /* ═══ أوراق المحكّمين ═══ */

  await t.test('محكّمٌ يرفع ورقته باسمه، ولا يرفع باسم زميله', async () => {
    const db = ctx('judge', 'uid-judge-1');
    await assertFails(setDoc(doc(db, at('judge_submissions', 'sub-forged')), stamped('uid-judge-2', { score: 100 })));
    await assertSucceeds(setDoc(doc(db, at('judge_submissions', 'sub-1')), stamped('uid-judge-1', { score: 92 })));
  });

  await t.test('محكّمٌ لا يقرأ ورقة زميله — وهذا هو الحياد نفسه', async () => {
    await asGod(db => setDoc(doc(db, at('judge_submissions', 'sub-2')), stamped('uid-judge-2', { score: 78 })));
    const mine = ctx('judge', 'uid-judge-1');
    await assertSucceeds(getDoc(doc(mine, at('judge_submissions', 'sub-1'))));
    await assertFails(getDoc(doc(mine, at('judge_submissions', 'sub-2'))));
  });

  await t.test('محكّمٌ لا يعدّل ورقة زميله ولو عرف رقمها', async () => {
    const db = ctx('judge', 'uid-judge-1');
    await assertFails(updateDoc(doc(db, at('judge_submissions', 'sub-2')), { score: 40 }));
    /* والورقة تبقى كما تركها صاحبها. */
    await asGod(async god => {
      const snapshot = await getDoc(doc(god, at('judge_submissions', 'sub-2')));
      assert.equal(snapshot.data()?.score, 78, 'ورقة المحكّم تغيّرت رغم رفض القاعدة');
    });
  });

  await t.test('رئيس اللجنة والمدقّق يقرآن كل الأوراق — وإلا تعذّرت المراجعة', async () => {
    for (const role of ['head_judge', 'auditor', 'comp_admin']) {
      await assertSucceeds(getDoc(doc(ctx(role, `uid-${role}`), at('judge_submissions', 'sub-2'))));
    }
  });

  await t.test('محكّمٌ لا يقرأ أحداث زميله ولا يكتب حدثًا باسمه', async () => {
    const ev = (uid: string, id: string) => stamped(uid, { id, sessionId: 's1', judgeId: 'usr-x', type: 'x', penalty: 1 });
    await assertFails(setDoc(doc(ctx('judge', 'uid-judge-1'), at('judge_events', 'sc-ev-f')), ev('uid-judge-2', 'sc-ev-f')));
    await assertFails(setDoc(doc(ctx('judge', 'uid-judge-1'), at('judge_events', 'sc-ev-id')), ev('uid-judge-1', 'sc-ev-other')));
    await assertSucceeds(setDoc(doc(ctx('judge', 'uid-judge-1'), at('judge_events', 'sc-ev-1')), ev('uid-judge-1', 'sc-ev-1')));
    await asGod(db => setDoc(doc(db, at('judge_events', 'sc-ev-2')), ev('uid-judge-2', 'sc-ev-2')));
    await assertSucceeds(getDoc(doc(ctx('judge', 'uid-judge-1'), at('judge_events', 'sc-ev-1'))));
    await assertFails(getDoc(doc(ctx('judge', 'uid-judge-1'), at('judge_events', 'sc-ev-2'))));
    for (const role of ['head_judge', 'auditor', 'comp_admin']) await assertSucceeds(getDoc(doc(ctx(role, `uid-${role}`), at('judge_events', 'sc-ev-2'))));
  });

  await t.test('الإرسال المقفل لا يُعدَّل بعد القفل إلا بإلحاق بصمة الاستقلال مرة واحدة', async () => {
    const db = ctx('judge', 'uid-judge-1');
    await asGod(g => setDoc(doc(g, at('judge_submissions', 'sub-lock')), stamped('uid-judge-1', { locked: true, totalScore: 90 })));
    await assertFails(updateDoc(doc(db, at('judge_submissions', 'sub-lock')), { totalScore: 100 }));
    await assertFails(updateDoc(doc(db, at('judge_submissions', 'sub-lock')), { locked: false }));
    await assertSucceeds(updateDoc(doc(db, at('judge_submissions', 'sub-lock')), { independenceCommitmentHash: 'h1', independenceCommittedAt: 't', independenceCommitmentVersion: 'MIZAN-JUDGE-INDEPENDENCE-v1', independenceCommitmentAssurance: 'client_sha256_commitment', updatedAt: 'now' }));
    await assertFails(updateDoc(doc(db, at('judge_submissions', 'sub-lock')), { independenceCommitmentHash: 'h2' }));
    await asGod(g => setDoc(doc(g, at('judge_submissions', 'sub-open')), stamped('uid-judge-1', { locked: false, totalScore: 10 })));
    await assertSucceeds(updateDoc(doc(db, at('judge_submissions', 'sub-open')), { totalScore: 20 }));
  });

  await t.test('ربط المحكّم بلجنته: حدثٌ بلجنة غير لجانه يُرفض، وبلا مطالبة لجان يمرّ (ترحيل)', async () => {
    const ev = (id: string, committeeId?: string) => stamped('uid-cj', { id, sessionId: 's1', judgeId: 'usr-j', type: 'x', penalty: 1, ...(committeeId ? { committeeId } : {}) });
    const bound = env!.authenticatedContext('uid-cj', { role: 'judge', org_id: ORG, competition_id: COMP, committee_ids: ['c1'] }).firestore() as unknown as Firestore;
    await assertSucceeds(setDoc(doc(bound, at('judge_events', 'cj-ok')), ev('cj-ok', 'c1')));
    await assertFails(setDoc(doc(bound, at('judge_events', 'cj-other')), ev('cj-other', 'c2')));
    await assertFails(setDoc(doc(bound, at('judge_events', 'cj-none')), ev('cj-none')));
    await assertFails(setDoc(doc(bound, at('judge_submissions', 'cj-sub')), stamped('uid-cj', { committeeId: 'c2', locked: false })));
    await assertSucceeds(setDoc(doc(bound, at('judge_submissions', 'cj-sub2')), stamped('uid-cj', { committeeId: 'c1', locked: false })));
    const legacy = env!.authenticatedContext('uid-cj', { role: 'judge', org_id: ORG, competition_id: COMP }).firestore() as unknown as Firestore;
    await assertSucceeds(setDoc(doc(legacy, at('judge_events', 'cj-legacy')), ev('cj-legacy')));
  });

  await t.test('قرار التعادل: مقترح موقَّع ومعلَّل، ولا ينفذ إلا بتوقيع ثانٍ من هوية أخرى', async () => {
    const tie = (uid: string, id: string, extra: Record<string, unknown> = {}) => stamped(uid, { id, outcome: 'ordered', orderedParticipantIds: ['a', 'b'], reason: 'لائحة المسابقة تفضّل الأعلى في التجويد', decidedBy: { userId: 'usr-1', role: 'comp_admin' }, status: 'proposed', signerUids: [uid], ...extra });
    const adm = ctx('comp_admin', 'uid-ca');
    await assertFails(setDoc(doc(adm, at('tie_decisions', 't1')), tie('uid-other', 't1')));
    await assertFails(setDoc(doc(adm, at('tie_decisions', 't2')), tie('uid-ca', 't2', { reason: 'قصير' })));
    await assertFails(setDoc(doc(adm, at('tie_decisions', 't3')), tie('uid-ca', 't3', { orderedParticipantIds: [] })));
    await assertFails(setDoc(doc(ctx('judge', 'uid-judge-1'), at('tie_decisions', 't4')), tie('uid-judge-1', 't4')));
    await assertFails(setDoc(doc(adm, at('tie_decisions', 't6')), tie('uid-ca', 't6', { status: 'final' })));
    await assertFails(setDoc(doc(adm, at('tie_decisions', 't7')), tie('uid-ca', 't7', { signerUids: ['uid-ca', 'uid-x'] })));
    await assertSucceeds(setDoc(doc(adm, at('tie_decisions', 't5')), tie('uid-ca', 't5')));
    await assertFails(updateDoc(doc(adm, at('tie_decisions', 't5')), { reason: 'تغيير بعد الاقتراح لا يجوز' }));
    // لا يوقّع صاحبُ الاقتراح مرتين، ولا يوقّع قاضٍ عادي، ولا يُعدَّل المضمون مع التوقيع
    const sign = (uid: string, extra: Record<string, unknown> = {}) => ({ uploaderUid: uid, signerUids: ['uid-ca', uid], status: 'final', signatures: [{ userId: uid }], updatedAt: 'now', ...extra });
    await assertFails(updateDoc(doc(adm, at('tie_decisions', 't5')), { ...sign('uid-ca'), signerUids: ['uid-ca', 'uid-ca'] }));
    await assertFails(updateDoc(doc(ctx('judge', 'uid-judge-1'), at('tie_decisions', 't5')), sign('uid-judge-1')));
    await assertFails(updateDoc(doc(ctx('head_judge', 'uid-hj'), at('tie_decisions', 't5')), sign('uid-hj', { reason: 'تغيير خفي مع التوقيع' })));
    await assertFails(updateDoc(doc(ctx('head_judge', 'uid-hj'), at('tie_decisions', 't5')), sign('uid-hj', { status: 'proposed' })));
    await assertSucceeds(updateDoc(doc(ctx('head_judge', 'uid-hj'), at('tie_decisions', 't5')), sign('uid-hj')));
    // بعد النفاذ لا تعديل ولا توقيع ثالث
    await assertFails(updateDoc(doc(ctx('org_admin', 'uid-oa'), at('tie_decisions', 't5')), sign('uid-oa')));
  });

  await t.test('متسابقٌ لا يقرأ أوراق التحكيم أصلًا', async () => {
    await assertFails(getDoc(doc(ctx('participant', 'uid-p1'), at('judge_submissions', 'sub-1'))));
  });

  await t.test('ولا أحد يحذف ورقة تحكيم — ولا صاحبها', async () => {
    await assertFails(deleteDoc(doc(ctx('judge', 'uid-judge-1'), at('judge_submissions', 'sub-1'))));
    await assertFails(deleteDoc(doc(ctx('super_admin', 'uid-root'), at('judge_submissions', 'sub-1'))));
  });

  /* ═══ النتائج ═══ */

  await t.test('المحكّم يرفع رأيه ولا يكتب النتيجة — يقرّرها رئيس اللجنة', async () => {
    await assertFails(setDoc(doc(ctx('judge', 'uid-judge-1'), at('results', 'res-1')), stamped('uid-judge-1', { total: 99 })));
    await assertSucceeds(setDoc(doc(ctx('head_judge', 'uid-hj'), at('results', 'res-1')), stamped('uid-hj', { total: 91 })));
  });

  await t.test('متسابقٌ لا يقرأ النتيجة من الباب الخلفي قبل إعلانها', async () => {
    await assertFails(getDoc(doc(ctx('participant', 'uid-p1'), at('results', 'res-1'))));
    await assertFails(getDoc(doc(ctx('guardian', 'uid-g1'), at('results', 'res-1'))));
  });

  await t.test('ولا تُقرأ نتيجةٌ بلا هوية أصلًا', async () => {
    const anon = env!.unauthenticatedContext().firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(anon, at('results', 'res-1'))));
    await assertFails(setDoc(doc(anon, at('results', 'res-anon')), stamped('none', { total: 100 })));
  });

  await t.test('ولا نتيجة تُحذف', async () => {
    await assertFails(deleteDoc(doc(ctx('comp_admin', 'uid-ca'), at('results', 'res-1'))));
  });

  await t.test('إدارةُ منظمةٍ أخرى لا تصل إلى نتائج هذه — ولو كانت مديرًا عندها', async () => {
    const stranger = ctx('comp_admin', 'uid-other', OTHER_ORG, OTHER_COMP);
    await assertFails(getDoc(doc(stranger, at('results', 'res-1'))));
    await assertFails(setDoc(doc(stranger, at('results', 'res-x')), stamped('uid-other', { total: 5 })));
  });

  await t.test('مسابقةٌ انتهت: يبقى الأرشيف للمدقّق والإدارة، ويُغلق عمّن كان يشتغل فيها', async () => {
    await asGod(db => setDoc(doc(db, at('results', 'res-old', ORG, CLOSED)), stamped('uid-hj', { total: 88 })));
    const closed = (role: string) => env!.authenticatedContext(`uid-${role}-c`, { role, org_id: ORG, competition_id: CLOSED }).firestore() as unknown as Firestore;
    await assertSucceeds(getDoc(doc(closed('auditor'), at('results', 'res-old', ORG, CLOSED))));
    await assertSucceeds(getDoc(doc(closed('org_admin'), at('results', 'res-old', ORG, CLOSED))));
    await assertFails(getDoc(doc(closed('judge'), at('results', 'res-old', ORG, CLOSED))));
    /* ولا يُكتب في مسابقةٍ انتهت — ولو كان الكاتب رئيس اللجنة. */
    await assertFails(setDoc(doc(closed('head_judge'), at('results', 'res-new', ORG, CLOSED)), stamped('uid-hj', { total: 70 })));
  });

  /* ═══ التظلمات ═══ */

  await t.test('متسابقٌ يتظلّم باسمه لا باسم غيره', async () => {
    const db = ctx('participant', 'uid-p1');
    await assertFails(setDoc(doc(db, at('appeals', 'app-forged')), stamped('uid-p2', { reason: 'باسم غيري' })));
    await assertSucceeds(setDoc(doc(db, at('appeals', 'app-1')), stamped('uid-p1', { reason: 'مراجعة درجة' })));
  });

  await t.test('ولا يقرأ تظلّم متسابقٍ آخر', async () => {
    await asGod(db => setDoc(doc(db, at('appeals', 'app-2')), stamped('uid-p2', { reason: 'تظلّم غيري' })));
    const mine = ctx('participant', 'uid-p1');
    await assertSucceeds(getDoc(doc(mine, at('appeals', 'app-1'))));
    await assertFails(getDoc(doc(mine, at('appeals', 'app-2'))));
  });

  await t.test('ولا يعدّل تظلّم غيره', async () => {
    await assertFails(updateDoc(doc(ctx('participant', 'uid-p1'), at('appeals', 'app-2')), { reason: 'غيّرتُه' }));
  });

  await t.test('من ينظر في التظلّم يقرؤه كلَّه', async () => {
    for (const role of ['head_judge', 'comp_admin', 'auditor', 'support_agent']) {
      await assertSucceeds(getDoc(doc(ctx(role, `uid-${role}`), at('appeals', 'app-1'))));
    }
  });

  await t.test('ولا تظلّم يُحذف — ولا من رئيس اللجنة', async () => {
    await assertFails(deleteDoc(doc(ctx('head_judge', 'uid-hj'), at('appeals', 'app-1'))));
  });

  /* ═══ السجلّ ═══ */

  await t.test('السجلُّ يُكتب فيه باسم كاتبه لا باسم سواه', async () => {
    const db = ctx('ops_manager', 'uid-ops');
    await assertFails(setDoc(doc(db, at('audit', 'ev-forged')), stamped('uid-someone-else', { action: 'انتحال' })));
    await assertSucceeds(setDoc(doc(db, at('audit', 'sc-ev-1')), stamped('uid-ops', { action: 'فتح قاعة' })));
  });

  await t.test('ولا يُعدَّل حدثٌ كُتب — وإلا فليس سجلًّا', async () => {
    for (const role of ['ops_manager', 'comp_admin', 'head_judge', 'super_admin', 'auditor']) {
      await assertFails(updateDoc(doc(ctx(role, `uid-${role}`), at('audit', 'sc-ev-1')), { action: 'شيء آخر' }));
    }
    /* والنصّ يبقى كما كُتب أول مرة. */
    await asGod(async god => {
      const snapshot = await getDoc(doc(god, at('audit', 'sc-ev-1')));
      assert.equal(snapshot.data()?.action, 'فتح قاعة', 'حدث السجلّ تغيّر رغم رفض القاعدة');
    });
  });

  await t.test('ولا يُحذف — ولا من مالك المنصة', async () => {
    for (const role of ['super_admin', 'org_admin', 'comp_admin', 'auditor']) {
      await assertFails(deleteDoc(doc(ctx(role, `uid-${role}`), at('audit', 'sc-ev-1'))));
    }
    await asGod(async god => {
      const snapshot = await getDoc(doc(god, at('audit', 'sc-ev-1')));
      assert.equal(snapshot.exists(), true, 'حدث السجلّ اختفى رغم رفض القاعدة');
    });
  });

  await t.test('ومن لا شأن له بالسجلّ لا يقرؤه', async () => {
    for (const role of ['participant', 'guardian', 'judge', 'broadcast_operator']) {
      await assertFails(getDoc(doc(ctx(role, `uid-r-${role}`), at('audit', 'sc-ev-1'))));
    }
  });

  /* ═══ بيانات المتسابقين ═══ */

  await t.test('متسابقٌ لا يكتب في سجلّ المتسابقين ولا يقرأ سجلّ غيره', async () => {
    await asGod(db => setDoc(doc(db, at('participants', 'part-1')), stamped('uid-admin', { code: 'A-001' })));
    await assertFails(setDoc(doc(ctx('participant', 'uid-p1'), at('participants', 'part-1')), stamped('uid-p1', { code: 'A-999' })));
    await assertFails(getDoc(doc(ctx('participant', 'uid-p1'), at('participants', 'part-1'))));
  });

  await t.test('ورتبةٌ بلا مطالبةِ مسابقةٍ تُرفض، لا تُفتح افتراضًا', async () => {
    const noComp = env!.authenticatedContext('uid-nc', { role: 'head_judge', org_id: ORG }).firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(noComp, at('results', 'res-1'))));
    await assertFails(getDoc(doc(noComp, at('judge_submissions', 'sub-1'))));
  });
});
