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
    /** `ticket` هو الرقم المطبوع على تذكرته (الأصلي إن نُقل)، و`size` طول الطابور كما يقرؤه شريط صفحته. */
    queue?: { number: number; ticket: number; size: number; ahead: number; waitMinutes: number; expectedAt: string };
    resultHeld: boolean;
    /** `rank` و`standing` هما ما تعرضه بطاقة نتيجته في صفحته، وبالقاعدة نفسها: لا قبل أن تسمح السياسة. */
    result?: { score: number; status: string; category: string; sealed: boolean; rank?: number; standing?: NativeStanding };
    certificate?: { number: string; issuedAt: string };
    /** حمولة رمز الدخول (QR) كما تبنيها صفحته `makeMizanPassPayload`، للمقبول وحده. */
    pass?: string;
    selfCheckIn: boolean;
    appeals: boolean;
    /** آخر نقلٍ لطابوره، ما دام ينتظر (كما تعرضه صفحته). */
    transfer?: { from: string; to: string; waitedMinutes: number; equity: boolean; wouldBe: number; fair: number; reason: string };
    /** نطاق فئته: «لن تُسأل خارج هذا النطاق» — قبل أن ينتهي اختباره. */
    scope?: { text: string; juz: number; ayat: number; blocked: boolean };
    /** «سجل مشاركات ميزان» (أول ثلاثة كما في صفحته). */
    passport: { competition: string; year: string; category: string; verified: boolean }[];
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
    /** «ابدأ من هنا»: خطوات الإعداد الست كما تحسبها صفحة المسابقة. */
    setup: { id: string; title: string; note: string; done: boolean }[];
    /** «ما يحتاج انتباهك»: بنود الإعداد للجميع؛ حالات المراجعة والأعطال (وفيها أسماء) لمن يرى القائمة في الويب فقط. */
    attention: { id: string; title: string; kind: 'setup' | 'review' | 'incident'; tone: 'critical' | 'warning' | 'info'; count: number }[];
    /** «اعتماد النتائج x من 2» حين تشترط المسابقة اعتمادين. */
    seal: { approvals: number; required: number };
    /** رابط التسجيل العام، بعد فتح المسابقة فقط. */
    registrationLink: string;
    /** أرقام الشهادات الصادرة (للبحث)، لمن يرى القائمة في الويب فقط. */
    certificates: { number: string; code: string; name: string }[];
  };
};

export type NativeStanding = { percentage: number; text: string; threshold: number | null };

/** ما يُحسب في الصفحة بمكتباتها (النطاق، المسطرة، الجاهزية) ويصل هنا بيانًا جاهزًا. */
export type SnapshotExtras = {
  participant?: {
    scope?: { text: string; juz: number; ayat: number; blocked: boolean };
    standing?: NativeStanding;
    selfCheckIn: boolean;
    appeals: boolean;
    passport: AnyRec[];
  };
  overview?: {
    setup: { id: string; title: string; note: string; done: boolean }[];
    readiness: { id: string; title: string }[];
    reviews: { id: string; title: string; tone: 'critical' | 'warning' | 'info' }[];
    incidents: { id: string; title: string; tone: 'critical' | 'warning' | 'info'; count: number }[];
    sealApprovals: number;
    dualSeal: boolean;
    origin: string;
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
  extras?: SnapshotExtras;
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

/** حمولة رمز الدخول نفسها التي تبنيها الصفحة (`makeMizanPassPayload` في RealQRCode.tsx). */
export const passPayload = (code: string) => `MZ1|${code.trim()}`;
const FINISHED = new Set(['tested', 'certified', 'appealed']);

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
        selfCheckIn: !!i.extras?.participant?.selfCheckIn, appeals: !!i.extras?.participant?.appeals,
        passport: (i.extras?.participant?.passport || []).filter(x => str(x.participantId) === str(me.id) && inComp(x)).slice(0, 3).map(x => ({
          competition: pick(ar, x.competitionNameArabic, x.competitionName), year: str(x.year), category: pick(ar, x.categoryNameArabic, x.categoryName), verified: !!x.verified,
        })),
      };
      if (me.status === 'approved') snap.participant.pass = passPayload(str(me.code));
      const t = me.lastQueueTransfer;
      if (t && me.status === 'in_queue') snap.participant.transfer = {
        from: str(t.fromCommitteeCode), to: str(t.toCommitteeCode), waitedMinutes: num(t.waitedMinutes), equity: !!t.equityApplied,
        wouldBe: num(t.positionIfAppended), fair: num(t.fairPosition), reason: str(t.reason),
      };
      const scope = i.extras?.participant?.scope;
      if (scope && !FINISHED.has(str(me.status))) snap.participant.scope = scope;
      if (com) snap.participant.committee = { code: str(com.code), name: pick(ar, com.nameArabic, com.name), hall: str(com.venueHall), status: str(com.status) };
      if (me.status === 'in_queue' && i.queueEstimate) {
        snap.participant.queue = { number: num(me.queueNumber), ticket: num(me.originalQueueNumber || me.queueNumber || 1), size: num((i.queueEstimate as AnyRec).basis?.queueSize), ahead: num(i.queueEstimate.ahead), waitMinutes: num(i.queueEstimate.estimatedWaitMinutes), expectedAt: str(i.queueEstimate.expectedTurnAt) };
      }
      // النتيجة بالقاعدة نفسها التي تعرضها صفحته: لا تظهر قبل أن تسمح السياسة.
      if (res && i.resultVisible) {
        snap.participant.result = { score: num(res.finalScore), status: str(res.status), category: pick(ar, res.categoryNameArabic, res.categoryName), sealed: res.status === 'sealed' || res.status === 'published' };
        if (num(res.rank) > 0) snap.participant.result.rank = num(res.rank);
        if (i.extras?.participant?.standing) snap.participant.result.standing = i.extras.participant.standing;
      }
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
      setup: [], attention: [], seal: { approvals: 0, required: 0 }, registrationLink: '', certificates: [],
    };
    const ov = i.extras?.overview;
    if (ov) {
      snap.admin.setup = ov.setup.map(x => ({ id: str(x.id), title: str(x.title), note: str(x.note), done: !!x.done }));
      snap.admin.attention = ov.readiness.map(x => ({ id: str(x.id), title: str(x.title), kind: 'setup' as const, tone: 'info' as const, count: 1 }));
      if (ROSTER_ROLES.has(role)) {
        snap.admin.attention.push(
          ...ov.reviews.slice(0, 6).map(x => ({ id: str(x.id), title: str(x.title), kind: 'review' as const, tone: x.tone, count: 1 })),
          ...ov.incidents.slice(0, 4).map(x => ({ id: str(x.id), title: str(x.title), kind: 'incident' as const, tone: x.tone, count: Math.max(1, num(x.count)) })),
        );
      }
      if (ov.dualSeal) snap.admin.seal = { approvals: Math.max(0, num(ov.sealApprovals)), required: 2 };
      const open = !['draft', 'configured'].includes(str(comp?.status));
      if (open && compId && /^https:\/\//.test(ov.origin)) snap.admin.registrationLink = `${ov.origin.replace(/\/$/, '')}/#register?comp=${encodeURIComponent(compId)}`;
    }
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
      snap.admin.certificates = i.certificates.filter(inComp).slice(0, MAX_ROSTER).map(c => {
        const p = parts.find(x => x.id === c.participantId);
        return { number: str(c.certificateNumber), code: str(p?.code), name: p ? pick(ar, p.fullNameArabic, p.fullName) : '' };
      }).filter(c => c.number);
    }
  }
  return snap;
}
