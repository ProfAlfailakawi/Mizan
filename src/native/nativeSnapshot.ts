/**
 * لقطة قراءة فقط تنشرها الصفحة للشاشات الأصلية (apple/ios/App/App/Screens).
 *
 * سلامة المسابقة: هذه الدالة لا تحسب درجة ولا ترتيبًا ولا سحبًا ولا تقرّر من يرى ماذا.
 *  - المتسابق يرى نتيجته بالقاعدة نفسها التي تطبّقها صفحته (`resultVisible` تصل جاهزة).
 *  - المحكّم يرى اللجنة والطابور برموز الوصول فقط: لا أسماء ولا درجات ولا تقييم أحد.
 *  - الإدارة ترى أعداد الحالات واللجان، وأسماء المتسابقين وحالتهم، ودرجاتٍ لنتائج
 *    «مختومة» أو «منشورة» فقط؛ نتيجة قيد الحساب لا تغادر الصفحة أبدًا.
 *  - لا بريد ولا هاتف ولا هوية ولا رمز وصول يُنشر.
 * التحكيم المباشر وتسجيل الدرجات والتلاوات تبقى في الويب.
 */

export type NativeSnapshotCompetition = {
  id: string; name: string; edition: string; status: string; start: string; end: string; venue: string;
  registered: number; approved: number; attended: number; day: number; days: number;
};

export type NativeSnapshot = {
  v: 1;
  role: string;
  account: string;
  name: string;
  ar: boolean;
  competition: NativeSnapshotCompetition | null;
  /** مسابقات الجهة لمن يديرها (قراءة فقط). */
  competitions: (NativeSnapshotCompetition & { current: boolean })[];
  participant?: {
    id: string; code: string; name: string; status: string; stage: number; category: string; riwaya: string; country: string;
    arrivalSlot: string; checkedInAt: string;
    committee?: { code: string; name: string; hall: string; status: string };
    queue?: { number: number; ahead: number; waitMinutes: number; expectedAt: string };
    resultHeld: boolean;
    result?: { score: number; status: string; category: string };
    certificate?: { number: string; issuedAt: string };
  };
  judge?: {
    committee?: { code: string; name: string; hall: string; status: string; completed: number; averageMinutes: number; categories: string[] };
    queue: { code: string; category: string; queueNumber: number; status: string }[];
    waiting: number;
    inSession: boolean;
  };
  admin?: {
    total: number;
    counts: Record<string, number>;
    committees: { id: string; code: string; name: string; hall: string; status: string; queue: number; done: number; judges: number }[];
    results: { total: number; sealed: number; published: number; pending: number };
    participants: { id: string; code: string; name: string; status: string; category: string; committee: string }[];
    published: { code: string; name: string; score: number; category: string }[];
  };
};

const ADMIN_ROLES = new Set(['comp_admin', 'org_admin', 'ops_manager', 'super_admin', 'operator_owner', 'operator_admin']);
/** الأدوار التي ترى قائمة أسماء المتسابقين في الويب أصلًا. */
const ROSTER_ROLES = new Set(['comp_admin', 'org_admin', 'ops_manager']);
const JUDGE_ROLES = new Set(['judge', 'head_judge']);
export const MAX_ROSTER = 400;

type AnyRec = Record<string, any>;
export type SnapshotInput = {
  ar: boolean;
  user: AnyRec;
  competition: AnyRec | null;
  competitions: AnyRec[];
  participants: AnyRec[];
  committees: AnyRec[];
  judges: AnyRec[];
  results: AnyRec[];
  certificates: AnyRec[];
  /** قاعدة ظهور النتيجة للمتسابق، محسوبة في صفحته (سياسة المسابقة). */
  resultVisible: boolean;
  queueEstimate: { ahead: number; estimatedWaitMinutes: number; expectedTurnAt: string } | null;
  /** المرحلة 1..5 كما تحسبها صفحة المتسابق. */
  stage: number;
};

const str = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const pick = (ar: boolean, a: unknown, e: unknown) => str(ar ? a || e : e || a);

export function competitionBrief(c: AnyRec, ar: boolean): NativeSnapshotCompetition {
  return {
    id: str(c.id), name: pick(ar, c.nameArabic, c.name), edition: str(c.edition), status: str(c.status),
    start: str(c.startDate), end: str(c.endDate), venue: str(c.venueName),
    registered: num(c.totalRegistered), approved: num(c.totalApproved), attended: num(c.totalAttended),
    day: num(c.currentDay), days: num(c.totalDays),
  };
}

const categoryName = (comp: AnyRec | null, id: string, ar: boolean) => {
  const c = (comp?.categories || []).find((x: AnyRec) => x.id === id);
  return c ? pick(ar, c.nameArabic, c.name) : '';
};

export const stageOfStatus = (s: string) =>
  s === 'draft' || s === 'submitted' || s === 'under_review' ? 1 : s === 'approved' ? 2 : s === 'checked_in' || s === 'in_queue' ? 3 : s === 'in_session' ? 4 : 5;

export function buildNativeSnapshot(i: SnapshotInput): NativeSnapshot {
  const { ar, user, competition: comp } = i;
  const role = str(user?.role);
  const snap: NativeSnapshot = {
    v: 1, role, account: str(user?.id), name: pick(ar, user?.nameArabic, user?.name), ar,
    competition: comp ? competitionBrief(comp, ar) : null,
    competitions: [],
  };
  const compId = str(comp?.id);
  const inComp = (x: AnyRec) => str(x.competitionId) === compId;
  const parts = i.participants.filter(inComp);
  const committees = i.committees.filter(inComp);

  if (role === 'participant') {
    const me = parts.find(p => str(p.email).toLowerCase() === str(user?.email).toLowerCase());
    if (me) {
      const com = committees.find(c => c.id === me.assignedCommitteeId);
      const res = i.results.find(r => inComp(r) && r.participantId === me.id);
      const cert = i.certificates.find(c => inComp(c) && c.participantId === me.id);
      snap.participant = {
        id: str(me.id), code: str(me.code), name: pick(ar, me.fullNameArabic, me.fullName), status: str(me.status), stage: i.stage,
        category: categoryName(comp, me.categoryId, ar), riwaya: str(me.riwaya), country: str(me.country),
        arrivalSlot: str(me.arrivalSlot), checkedInAt: str(me.checkedInAt),
        resultHeld: !!res && !i.resultVisible,
      };
      if (com) snap.participant.committee = { code: str(com.code), name: pick(ar, com.nameArabic, com.name), hall: str(com.venueHall), status: str(com.status) };
      if (me.status === 'in_queue' && i.queueEstimate) {
        snap.participant.queue = { number: num(me.queueNumber), ahead: num(i.queueEstimate.ahead), waitMinutes: num(i.queueEstimate.estimatedWaitMinutes), expectedAt: str(i.queueEstimate.expectedTurnAt) };
      }
      // النتيجة بالقاعدة نفسها التي تعرضها صفحته: لا تظهر قبل أن تسمح السياسة.
      if (res && i.resultVisible) snap.participant.result = { score: num(res.finalScore), status: str(res.status), category: pick(ar, res.categoryNameArabic, res.categoryName) };
      if (cert) snap.participant.certificate = { number: str(cert.certificateNumber), issuedAt: str(cert.issueDate) };
    }
  }

  if (JUDGE_ROLES.has(role)) {
    const me = i.judges.find(j => j.userId === user?.id || j.id === user?.id);
    const keys = new Set([str(user?.id), str(me?.id), str(me?.userId)].filter(Boolean));
    const com = committees.find(c => c.id === me?.assignedCommitteeId)
      || committees.find(c => (c.judgeIds || []).some((j: string) => keys.has(str(j))) || keys.has(str(c.headJudgeId)));
    const queue = com
      ? parts.filter(p => p.status === 'in_queue' && p.assignedCommitteeId === com.id)
          .sort((a, b) => num(a.queueOrderKey ?? a.queueNumber) - num(b.queueOrderKey ?? b.queueNumber))
          // رمز الوصول وحده: لا اسم ولا بيانات شخصية في قائمة المحكّم الأصلية.
          .slice(0, 60).map(p => ({ code: str(p.code), category: categoryName(comp, p.categoryId, ar), queueNumber: num(p.queueNumber), status: str(p.status) }))
      : [];
    snap.judge = {
      queue, waiting: queue.length, inSession: !!com?.currentParticipantId,
      committee: com ? {
        code: str(com.code), name: pick(ar, com.nameArabic, com.name), hall: str(com.venueHall), status: str(com.status),
        completed: num(com.completedCount), averageMinutes: num(com.averageSessionMinutes),
        categories: (com.assignedCategories || []).map((id: string) => categoryName(comp, id, ar)).filter(Boolean),
      } : undefined,
    };
  }

  if (ADMIN_ROLES.has(role)) {
    snap.competitions = i.competitions.map(c => ({ ...competitionBrief(c, ar), current: str(c.id) === compId }));
    const counts: Record<string, number> = {};
    for (const p of parts) counts[str(p.status)] = (counts[str(p.status)] || 0) + 1;
    const results = i.results.filter(inComp);
    const sealed = results.filter(r => r.status === 'sealed').length;
    const published = results.filter(r => r.status === 'published').length;
    snap.admin = {
      total: parts.length, counts,
      committees: committees.map(c => ({
        id: str(c.id), code: str(c.code), name: pick(ar, c.nameArabic, c.name), hall: str(c.venueHall), status: str(c.status),
        queue: parts.filter(p => p.status === 'in_queue' && p.assignedCommitteeId === c.id).length,
        done: num(c.completedCount), judges: (c.judgeIds || []).length,
      })),
      results: { total: results.length, sealed, published, pending: results.length - sealed - published },
      participants: [], published: [],
    };
    if (ROSTER_ROLES.has(role)) {
      snap.admin.participants = parts.slice(0, MAX_ROSTER).map(p => ({
        id: str(p.id), code: str(p.code), name: pick(ar, p.fullNameArabic, p.fullName), status: str(p.status),
        category: categoryName(comp, p.categoryId, ar), committee: str(committees.find(c => c.id === p.assignedCommitteeId)?.code),
      }));
      // درجات النتائج المختومة والمنشورة فقط.
      // الترتيب الرسمي إن كان لكل نتيجة مركزها؛ وإلا فبالرمز، حتى لا يبدو ترتيبُ القائمة حكمًا لم تُصدره المسطرة المعلنة.
      const final = results.filter(r => r.status === 'sealed' || r.status === 'published');
      const ranked = final.length > 0 && final.every(r => num(r.rank) > 0);
      final.sort((a, b) => ranked ? num(a.rank) - num(b.rank) : str(a.participantCode).localeCompare(str(b.participantCode)));
      snap.admin.published = final.slice(0, MAX_ROSTER)
        .map(r => ({ code: str(r.participantCode), name: pick(ar, r.participantNameArabic, r.participantName), score: num(r.finalScore), category: pick(ar, r.categoryNameArabic, r.categoryName) }));
    }
  }
  return snap;
}
