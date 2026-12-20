import type { QuranScope } from '../lib/quran-scope';
import type { ParticipantScopeSelectionRule, ParticipantScopeRecord, ParticipantScopeStatus } from '../lib/participant-scope';
import type { QuestionDistributionPlan } from '../lib/question-zones';
import type { RepeatPolicy } from '../lib/repeat-policy';
import type { DifficultyAssurance, SelectionReason } from '../lib/question-engine';

export type { QuranScope, ParticipantScopeSelectionRule, ParticipantScopeRecord, ParticipantScopeStatus, QuestionDistributionPlan, RepeatPolicy, DifficultyAssurance };

export type Role =
  | 'super_admin'
  | 'operator_owner'
  | 'operator_admin'
  | 'org_admin'
  | 'storage_admin'
  | 'billing_admin'
  | 'branch_admin'
  | 'comp_admin'
  | 'head_judge'
  | 'judge'
  | 'ops_manager'
  | 'exception_host'
  | 'delegation_manager'
  | 'participant'
  | 'broadcast_operator'
  | 'auditor'
  | 'guardian'
  | 'support_agent';

export interface User {
  id: string;
  name: string;
  nameArabic?: string;
  email: string;
  role: Role;
  organizationId: string;
  /** Direct managed-identity scope for operator staff. This is not an Organization. */
  operatorId?: string;
  competitionId?: string;
  /** نطاق وفد مدير الوفد؛ إن غاب فالوفد هو الحساب نفسه. */
  delegationId?: string;
  avatarUrl?: string;
  phone?: string;
  country?: string;
  mfaEnabled?: boolean;
  accountStatus?: 'invited'|'active'|'suspended'|'revoked';
  lastAuthenticatedAt?: string;
  identityAssurance?: 'demo'|'firebase'|'firebase_managed'|'federated_sso';
}

export interface BrandDisplayPlacements {
  showHeaderLogo?: boolean;
  showHeaderSlogan?: boolean;
  showHeaderContact?: boolean;
  showFooterContact?: boolean;
  showFooterAddress?: boolean;
  showFooterWebsite?: boolean;
  showOnCertificates?: boolean;
  showOnVenueScreens?: boolean;
  showOnPublicPortal?: boolean;
}

export interface OrganizationBrand {
  name: string;
  nameArabic: string;
  /** Short wordmark name shown in the header/splash lockup; falls back to MIZAN/ميزان.
      This is the white-label switch: set it and the buyer's name replaces "ميزان". */
  displayName?: string;
  displayNameArabic?: string;
  logoUrl?: string;
  primaryColor: string;
  accentColor: string;
  headerBackground?: string;
  subdomain?: string;
  customDomain?: string;
  emailSenderName?: string;
  emailSenderAddress?: string;
  certificateTheme?: 'quiet_authority'|'institutional'|'ceremonial';
  /** الشعار اللفظي أو رسالة الهوية */
  slogan?: string;
  sloganArabic?: string;
  /** الموقع الإلكتروني الرسمي للجهة */
  websiteUrl?: string;
  /** أرقام التواصل والدعم الرسمي */
  phoneNumber?: string;
  /** البريد الإلكتروني الرسمي للاستفسارات والدعم */
  supportEmail?: string;
  /** المقر والعنوان الجغرافي */
  address?: string;
  addressArabic?: string;
  /** مصفوفة خيارات التحكم بأماكن ظهور عناصر الهوية في واجهات النظام */
  displayPlacements?: BrandDisplayPlacements;
}

export interface Organization {
  id: string;
  name: string;
  nameArabic: string;
  code: string;
  brand: OrganizationBrand;
  plan: 'enterprise' | 'ministry' | 'standard';
  dataResidency: string;
  status: 'active' | 'suspended';
  createdAt: string;
  /**
   * عدد المراجعين العلميين المستقلين اللازمين لاعتماد مصدر قرآني. الافتراضي اثنان.
   * تضبطه السلطة العلمية للجهة صراحةً، ويُسجَّل في الأثر: اختيار «واحد» يعني أن مراجعًا
   * واحدًا هو السلطة العلمية كاملةً — قرار معلن لا تجاوز صامت.
   */
  scientificReviewersRequired?: 1 | 2;

  /** النطاق الفرعي تحت النطاق الأساسي (jamiat-x.mizan.app) — للعرض؛ سجل الخادم هو المرجع. */
  subdomain?: string;
  /** نطاقات خاصة توجّهها الجهة إلى هذا النشر. */
  customDomains?: string[];

}


export interface FeatureFlagRecord {
  id: string;
  organizationId?: string;
  key: string;
  enabled: boolean;
  environment: 'development'|'staging'|'production';
  updatedAt: string;
}
export type AutomationLevel = 'assisted' | 'automated' | 'autopilot';

export type CompetitionStatus =
  | 'draft'
  | 'configured'
  | 'registration_open'
  | 'registration_closed'
  | 'live'
  | 'paused'
  | 'judging_complete'
  | 'results_sealed'
  | 'results_published'
  | 'completed'
  | 'archived';

export interface CriterionRule {
  id: string;
  name: string;
  nameArabic: string;
  maxScore: number;
  weight: number;
  description?: string;
  assignedJudgeType?: 'all' | 'memorization' | 'tajweed' | 'performance' | string;
}

export interface PenaltyMapping {
  mistake: number;        // e.g., -0.5 or -1.0 for minor or major error
  promptOpening: number;  // e.g., -0.5 when judge opens / alerts
  repetition: number;     // e.g., -0.25
  tajweedMinor: number;   // e.g., -0.25
  tajweedMajor: number;   // e.g., -0.5
  hesitationStop: number; // e.g., -0.5
}

export interface RuleSet {
  id: string;
  version: string;
  name: string;
  judgesCountPerPanel: number;
  dropExtremes: boolean; // drop highest and lowest score
  criteria: CriterionRule[];
  penalties: PenaltyMapping;
  questionsPerParticipant: number;
  questionDurationMinutes: number;
  minimumPassingScore: number;
  tieBreakRules: ('tajweed_priority' | 'memorization_priority' | 'fewest_penalties' | 'additional_question')[];
  appealsAllowed: boolean;
  appealWindowHours: number;
  silentAIGuardianEnabled: boolean;
  frozenAt?: string;
}

export interface Category {
  id: string;
  competitionId: string;
  code: string;
  name: string;
  nameArabic: string;
  description: string;
  riwaya: string; // legacy display string; scientific logic resolves exact canonical reading contexts.
  /*
   * الروايات المسموح بها لهذه الفئة حين تُفتح على أكثر من رواية.
   *
   * بعض المسابقات تفتح الفئة الواحدة لعدّة روايات ويختار المتسابق روايته عند التسجيل.
   * و`riwaya` تبقى الافتراضية والأولى، فالفئات القديمة تعمل كما هي بلا هجرة بيانات.
   * وكل متسابق يحمل روايته في `Participant.riwaya`، وعليها يجري السحب والتحكيم — فالفئة
   * تحدّ المسموح، والمتسابق يختار منه.
   */
  allowedRiwayat?: string[];
  readingContexts?: { qiraahId:string; rawiId:string; tariqIds?:string[]; allowedWujuh?:string[] }[];
  memorizationScope: string; // e.g. "Full Quran", "20 Juz", "10 Juz", "5 Juz"
  juzCount: number;
  minAge?: number;
  maxAge?: number;
  genderConstraint?: 'all' | 'male' | 'female';
  targetParticipants: number;
  targetDurationMinutes: number;
  ruleSetId?: string;
  questionBlueprintId?: string;
  /** عدد الأسئلة لكل متسابق في هذه الفئة (يتجاوز الإعداد العام). */
  questionsCount?: number;
  /** عدد الآيات في مقطع السؤال لهذه الفئة (يتحكم بطول المقطع ⇒ كم يظهر من المصحف). */
  ayatPerQuestion?: number;
  /**
   * مقدار الموضع من وجه المصحف: وجه كامل أو نصفه أو ثلثه أو ربعه.
   * الوجه يُعرض كاملًا دائمًا على سطح المصحف؛ وهذا الإعداد يحدد كم منه يغطيه الموضع
   * المطلوب — فيقع التظليل على ذلك الجزء وحده. تقدير تقريبي لأن أطوال الآيات تختلف.
   */
  pagePortion?: 'full' | 'half' | 'third' | 'quarter';
  /** طريقة قياس طول مقطع السؤال في واجهة مدير الجهة. */
  passageMode?: 'ayat' | 'page_quarters';
  /** عدد أرباع الوجه؛ 1=¼، 2=½، 3=¾، 4=وجه، 5=وجه وربع... */
  pageQuarterUnits?: number;

  // ---- محرك النطاق ----------------------------------------------------------------------
  /*
   * A competition category is data + scope + rules, not a hard-coded competition type.
   * الفئة في ميزان تُعرّف بنطاقها وقواعدها الفعلية، لا باسمٍ ثابت داخل الكود.
   *
   * memorizationScope و juzCount أعلاه حقلان موروثان للعرض والتوافق فقط. لا يُشتق منهما
   * سحبٌ ولا عدالة ولا تحقّق؛ المرجع هو scope أدناه، وعند اختيار المتسابق فنطاقه المعتمد.
   */
  /** النطاق القرآني الحقيقي للفئة. */
  scope?: QuranScope;
  /** ثابت للجميع، أم مظلّة يختار المتسابق من داخلها؟ */
  scopeMode?: 'fixed' | 'participant_selected';
  /** نسخة نطاق الفئة. تُرفع مع كل تعديل، وتُسجَّل في كل نموذج أسئلة. */
  scopeVersion?: number;
  /** قواعد اختيار المتسابق حين يكون له اختيار. */
  selectionRule?: ParticipantScopeSelectionRule;
  /** توزيع الأسئلة على المناطق. */
  distribution?: QuestionDistributionPlan;
  /** سياسة التكرار الخاصة بهذه الفئة (تتقدّم على سياسة المسابقة). */
  repeatPolicy?: RepeatPolicy;
  /** حالة ترحيل النطاق من الحقول القديمة. */
  scopeMigration?: 'none' | 'derived_from_legacy' | 'needs_scope_confirmation';
  /** هل تشترط هذه الفئة مراجعة علمية لصعوبة السؤال؟ */
  requireReviewedDifficulty?: boolean;
}

/** تفصيل درجة العدالة — لا يُعرض رقم غامض بلا تفسير. */
export interface FairnessBreakdown {
  score: number;
  difficultyParity: number;
  scopeCoverage: number;
  repeatPressure: number;
  diversity: number;
  similarity: number;
  exposure: number;
  zoneCompliance: number;
  notesArabic: string[];
  notesEnglish: string[];
}

export interface QuestionModelQuestion {
  questionId: string;
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  zoneId: string | null;
  zoneName: string;
  difficultyRating: number;
  difficultyAssurance: DifficultyAssurance;
  reason: SelectionReason;
}

/** نموذج أسئلة متسابق واحد — الكيان الذي يُختم ويُدقَّق ويُبطَل عند تغيّر النطاق. */
export interface QuestionModelRecord {
  id: string;
  organizationId: string;
  competitionId: string;
  categoryId: string;
  participantId: string;
  batchId?: string;
  participantScopeVersion: number;
  scopeSignature: string;
  categoryScopeVersion: number;
  policyVersion: string;
  poolVersion: string;
  quranSourceVersion?: string;
  quranSourcePackageHash?: string;
  reading: { qiraahId?: string; rawiId?: string; tariqId?: string };
  questions: QuestionModelQuestion[];
  zones: { id: string; name: string; scopeSignature: string }[];
  aggregateDifficulty: number;
  difficultyVariance: number;
  minDifficulty: number;
  maxDifficulty: number;
  coverageAyahCount: number;
  repeatsUsed: number;
  relaxations: string[];
  fairness: FairnessBreakdown;
  generationMode: 'pre_generated' | 'just_in_time' | 'hybrid';
  engineVersion: string;
  seed?: string;
  seedCommitmentHash?: string;
  /** مخطّط بذرة السحب الحيّ؛ غيابه = المخطّط الأوّل (سحوبٌ سابقة لهذا الحقل). */
  drawSeedScheme?: 'MIZAN-DRAW-SEED-2';
  /** مصدر البذرة: خادمٌ التزم بها ولا يعيد إصدار غيرها، أو جهاز المشغّل (دون اتصال/تجريب فقط). غيابه = سحبٌ سابق. */
  seedSource?: 'server_committed' | 'client_local';
  status: 'draft' | 'sealed' | 'consumed' | 'invalidated';
  createdAt: string;
  sealedAt?: string;
  invalidatedAt?: string;
  invalidationReason?: string;
}

/** دفعة نماذج مُولَّدة مسبقًا مع تقرير عدالتها واعتمادها. */
export interface QuestionModelBatchRecord {
  id: string;
  organizationId: string;
  competitionId: string;
  categoryId: string;
  modelCount: number;
  reserveCount: number;
  policyVersion: string;
  poolVersion: string;
  categoryScopeVersion: number;
  repeatPolicyVersion: number;
  generationMode: 'pre_generated' | 'just_in_time' | 'hybrid';
  aggregateFairness: FairnessBreakdown;
  simulationId?: string;
  /** ما تعذّر توليده وسببه — بلا معرّف متسابق، فالسبب يُقال والهوية تُصان. */
  declaredFailures?: { code: string; ar: string; en: string; count: number }[];
  approvalState: 'draft' | 'approved' | 'sealed' | 'invalidated';
  approvedBy?: string;
  approvedAt?: string;
  sealedAt?: string;
  sealHash?: string;
  createdAt: string;
}

/** نتيجة محاكاة محفوظة — تقرير عدالة وتوزيع الأسئلة. */
export interface ScopeSimulationRecord {
  id: string;
  organizationId: string;
  competitionId: string;
  label: string;
  seed: string;
  participantCount: number;
  draws: number;
  metrics: Record<string, unknown>;
  clusters: { signature: string; label: string; participants: number; demand: number; supply: number; repeats: number }[];
  recommendations: { id: string; ar: string; en: string; severity: 'critical' | 'warning' | 'recommendation' }[];
  createdBy: string;
  createdAt: string;
  runtimeMs: number;
  syntheticData: boolean;
}

/** تجميدة إعدادات محرك النطاق قبل المسابقة — لقطة غير قابلة للتعديل منطقيًا. */
export interface ScopeEngineSealRecord {
  id: string;
  organizationId: string;
  competitionId: string;
  sealedAt: string;
  sealedBy: string;
  sealHash: string;
  categories: {
    categoryId: string;
    scopeSignature: string;
    scopeVersion: number;
    selectionRuleVersion: number;
    distributionVersion: number;
    repeatPolicyVersion: number;
    questionsPerParticipant: number;
  }[];
  participantScopeVersions: { participantId: string; version: number; scopeSignature: string }[];
  poolVersion: string;
  quranSourcePackageHash?: string;
  status: 'active' | 'superseded';
  supersededAt?: string;
  supersededReason?: string;
}

/** حجر موضع بعد اكتشاف عيب فيه — لا حذف، بل إبطالٌ موثّق وأثرٌ مقيس. */
export interface QuestionQuarantineRecord {
  id: string;
  organizationId: string;
  competitionId: string;
  /** مفاتيح المواضع المحجورة بصيغة «سورة:آية». */
  locusKeys: string[];
  /** معرّفات أسئلة البنك المحجورة إن كان الحجر على سؤال بعينه لا على موضع. */
  questionIds: string[];
  reason: string;
  raisedBy: string;
  raisedAt: string;
  severity: 'defect' | 'disputed_text' | 'leak' | 'policy';
  invalidatedModelIds: string[];
  affectedParticipantCount: number;
  remainingUniqueLoci: number;
  averageReuseAfter: number;
  canContinue: boolean;
  summaryArabic: string;
  summaryEnglish: string;
  status: 'active' | 'lifted';
  liftedAt?: string;
  liftedBy?: string;
  liftReason?: string;
}

/**
 * دورة حياة حجز السؤال (§66).
 *
 * سؤالٌ «مخصَّص» لمتسابق لم يحضر بعد لا يجوز أن يُسحب لغيره، ولا أن يبقى محجوزًا إلى الأبد
 * إن لم يحضر. فالحجز مؤقّت بمدة معلنة، وينتهي إلى أحد أبواب أربعة: كُشف، أو أُطلق، أو حُجر،
 * أو انقضت مدته فعاد إلى المخزون.
 */
export type QuestionReservationState = 'available' | 'temporarily_reserved' | 'assigned' | 'revealed' | 'released' | 'quarantined';

export interface QuestionReservationRecord {
  id: string;
  organizationId: string;
  competitionId: string;
  locusKey: string;
  questionId: string;
  participantId?: string;
  sessionId?: string;
  modelId?: string;
  state: QuestionReservationState;
  /** متى ينقضي الحجز المؤقت ويعود الموضع إلى المخزون. */
  expiresAt?: string;
  /** مفتاح إعادة المحاولة: الطلب نفسه مرتين لا يحجز موضعين. */
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
  history: { state: QuestionReservationState; at: string; by: string; reason?: string }[];
}

/**
 * تقرير عدالة وتوزيع الأسئلة (§98).
 *
 * ليس «شهادة علمية» — لا جهة علمية أصدرته. هو بيانُ ما فعله المحرك: كم سُحب، وكم تكرر،
 * وكم كان الحدّ الأدنى الرياضي للتكرار، وأين وقع الضغط، وبأي قواعد. بلا أسماء متسابقين.
 */
export interface FairnessReportRecord {
  id: string;
  organizationId: string;
  competitionId: string;
  titleArabic: string;
  titleEnglish: string;
  scope: 'competition' | 'category' | 'batch' | 'simulation';
  scopeRef?: string;
  generatedAt: string;
  generatedBy: string;
  engineVersion: string;
  policyVersion: string;
  reportHash: string;
  /** لا أسماء ولا أكواد متسابقين في أي قسم من هذا التقرير. */
  privacy: { participantIdentities: false; judgeScores: false };
  sections: {
    id: string;
    titleArabic: string;
    titleEnglish: string;
    rows: { labelArabic: string; labelEnglish: string; value: string; note?: string }[];
  }[];
  findings: { id: string; severity: 'critical' | 'warning' | 'recommendation' | 'passed'; ar: string; en: string }[];
  honestyNoteArabic: string;
  honestyNoteEnglish: string;
}

export interface Competition {
  id: string;
  organizationId: string;
  name: string;
  nameArabic: string;
  /** علامة بيضاء على مستوى المسابقة (تتقدّم على علامة الجهة): اسم الشعار وشعاره. */
  displayName?: string;
  displayNameArabic?: string;
  logoUrl?: string;
  edition: string;
  country: string;
  timezone: string;
  status: CompetitionStatus;
  automationLevel: AutomationLevel;
  startDate: string;
  endDate: string;
  registrationStartDate: string;
  registrationEndDate: string;
  categories: Category[];
  ruleSet: RuleSet;
  venueName: string;
  venuesCount: number;
  totalRegistered: number;
  totalApproved: number;
  totalAttended: number;
  currentDay: number;
  totalDays: number;
  policy?: CompetitionPolicy;
  ruleSets?: RuleSet[];
  /** Final operational lock. When set, competition-scoped access is blocked and records become read-only. */
  closedAt?: string;
  closedBy?: string;
  closureReason?: string;
  /*
   * سلسلة المسابقة ونُسَخها السنوية: «المسابقة الكبرى» سلسلةٌ، و2026 و2027 نسختان منها.
   * اختيارية كلها — المسابقات القديمة تبقى كما هي وتُربط لاحقًا إن شاء صاحبها.
   */
  seriesId?: string;
  seriesName?: string;
  seriesNameArabic?: string;
  editionLabel?: string;
  previousEditionId?: string;
  /** مصدر الإعداد عند النسخ: معرّف المسابقة المصدر وما نُسخ منها — لقطةٌ لا مرجعٌ حيّ. */
  clonedFrom?: { competitionId: string; at: string; parts: string[] };
  /** Revision timestamp of the published/public projection when a competition is read through that projection. */
  updatedAt?: string;
  readinessChecklist: {
    datesConfigured: boolean;
    categoriesConfigured: boolean;
    ruleSetFrozen: boolean;
    judgesAssigned: boolean;
    quranSourceLocked: boolean;
    devicesRegistered: boolean;
    certificatesReady: boolean;
  };
}

export type RegistrationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'checked_in'
  | 'in_queue'
  | 'in_session'
  | 'tested'
  | 'appealed'
  | 'certified';

export interface Participant {
  /** إجابات الحقول المخصّصة في نموذج التسجيل (الحقول الظاهرة فقط وقت الإرسال). */
  customAnswers?: Record<string, string | number | boolean | string[] | undefined>;
  /** رسوم التسجيل التي تفرضها الجهة — ليست رسوم ميزان. */
  registrationPayment?: { status: 'not_required' | 'pending' | 'paid' | 'refunded' | 'waived'; amountMinor: number; currency: string; receiptReference?: string; updatedAt: string; /** Set only by the server after the organization's gateway confirmed payment. */ provider?: string; intentId?: string; paidOnlineAt?: string };
  /** أثر تعديلات المتسابق بعد الإرسال: متى وأي الحقول — بلا القيم نفسها. */
  editHistory?: { at: string; fields: string[]; actor: 'participant' | 'staff' }[];
  /** مصدر التأهّل حين دُعي المتسابق من مرحلة تصفيات (هرم التأهيل). */
  qualifiedFrom?: { competitionId: string; participantId: string; qualificationId: string; rank: number; score: number; resultId: string; sealChecksum?: string };
  id: string;
  code: string; // e.g., A-104
  competitionId: string;
  organizationId: string;
  fullName: string;
  fullNameArabic: string;
  email: string;
  phone: string;
  country: string;
  nationality: string;
  nationalIdOrPassport: string;
  /** آخر أربعة محارف فقط. تُشتق محليًا لتبقى المطابقة ممكنة دون اتصال بعد حجب الرقم الكامل. */
  identityLast4?: string;
  dateOfBirth: string;
  gender: 'male' | 'female';
  categoryId: string;
  riwaya: string;
  institution?: string;
  delegationId?: string;
  status: RegistrationStatus;
  statusHistory: { status: RegistrationStatus; timestamp: string; actor: string; reason?: string }[];
  arrivalSlot?: string;
  checkedInAt?: string;
  checkInMethod?: 'kiosk_qr' | 'mobile_self' | 'exception_host';
  assignedCommitteeId?: string;
  queueNumber?: number;
  originalQueueNumber?: number;
  queueOrderKey?: number;
  queueTransferCount?: number;
  /**
   * ما وُعد به من انتظار لحظة دخوله الطابور — يُختم عندها لا عند النداء، وإلا قُورن
   * التقديرُ بنفسه. يُصفّى عند ندائه فيُعرف كم كان الوعد صادقًا.
   */
  promisedWaitMinutes?: number;
  /**
   * آخر نقلٍ جرى له، ليقرأه هو لا أن يُفاجأ به: من أين وإلى أين، وكم كان انتظاره، وأين
   * كان سيقع لولا التعويض وأين وقع به.
   */
  lastQueueTransfer?: {
    at: string;
    fromCommitteeCode: string;
    toCommitteeCode: string;
    waitedMinutes: number;
    positionIfAppended: number;
    fairPosition: number;
    equityApplied: boolean;
    reason: string;
  };
  /**
   * نُقل إلى لجنةٍ لا تحكم فئته.
   *
   * حالةٌ استثنائية لها أثرٌ واحد خطير: **أسئلته تبقى أسئلة فئته هو** — من يحفظ خمسة
   * وعشرين جزءًا يُسأل فيها ولو جلس أمام لجنةٍ مختصّةٍ بخمسة. النظام يفعل ذلك أصلًا
   * (النطاق المعتمد للمتسابق هو مرجع أهلية السؤال)، لكنّ اللجنة لا تعلم — فتظنّ الفارق
   * عطبًا، أو تحكم بمسطرة فئتها المعتادة. هذا الوسم هو ما يُعلمها.
   */
  crossCategoryException?: {
    at: string;
    fromCommitteeId: string;
    toCommitteeId: string;
    approvedBy: string;
    reason: string;
  };
  specialNeeds?: boolean;
  photoUrl?: string;
  documents?: { type: string; url: string; verified: boolean }[];
  /** Opaque capability tokens used by the public journey/guardian portals. They are never used as usernames or passwords. */
  journeyAccessToken?: string;
  guardianAccessToken?: string;
  /** Server-created public registrations retain only capability hashes; raw tokens are returned once and never persisted. */
  journeyAccessTokenHash?: string;
  /*
   * عند مَن الرمز الأصلي.
   *
   * `holder_only`: سُلّم للمسجِّل عند التسجيل العام ولم يُحفظ عند الجهة ولا في السحابة —
   * فلا شيء تنتظره مزامنة. `organizer`: أصدرته الجهة، فغيابه عن جهازٍ بعينه انتظارٌ في محلّه.
   * وبدون هذا التمييز كانت الحالتان واحدة، فتُمنع الجهة من إصدار بطاقةٍ لا يملكها أحد سواها.
   */
  journeyTokenCustody?: 'holder_only' | 'organizer';
  guardianAccessTokenHash?: string;
  createdAt: string;
}

export interface Committee {
  id: string;
  competitionId: string;
  name: string;
  nameArabic: string;
  code: string; // e.g. C1
  venueHall: string;
  assignedCategories: string[];
  headJudgeId: string;
  judgeIds: string[];
  // Specialties are scoped per panel: the same judge can carry a different scope on each
  // committee (e.g. "شامل" here, "تجويد" there). Keyed by the judge id used in judgeIds.
  judgeSpecialties?: Record<string, string[]>;
  status: 'ready' | 'testing' | 'paused' | 'offline';
  currentParticipantId?: string;
  completedCount: number;
  averageSessionMinutes: number;
  audioInputOk: boolean;
  devicesConnected: number;
}

export interface JudgeProfile {
  id: string;
  userId: string;
  name: string;
  nameArabic: string;
  title: string;
  country: string;
  specialty: 'memorization' | 'tajweed' | 'waqf_ibtida' | 'all' | string;
  specialties?: string[];
  certifiedRiwayat: string[];
  assignedCommitteeId?: string;
  conflictsDeclared: { participantId?: string; institution?: string; type: 'student' | 'relative' | 'institution'; hardConflict: boolean }[];
  calibrationScore: number; // e.g., 96.5% agreement in calibration lab
  isReady: boolean;
  identityGrantId?: string;
  competitionId?: string;
}

export interface QuestionPoolItem {
  id: string;
  surahNumber: number;
  surahNameArabic: string;
  surahNameEnglish: string;
  startAyah: number;
  endAyah: number;
  juzNumber: number;
  riwaya: string;
  expectedTextArabic: string;
  difficultyRating: number; // 1 to 5
  mutashabihatDensity: 'none' | 'low' | 'medium' | 'high';
  tajweedComplexity: 'basic' | 'intermediate' | 'advanced';
  timesUsed: number;
}

/*
 * سجلّ ما تُلي فعلًا في القاعة.
 *
 * خريطة «اليوم تُتلى في هذه القاعة» كانت تُبنى من الجلسة الجارية وحدها، فتبقى صفرًا في
 * كل لحظة لا يكون فيها أحدٌ واقفًا أمام لجنة — وتُمحى تمامًا بانتهاء كل جلسة. ومئتا جلسةٍ
 * أُنجزت في ذلك اليوم لم تترك أثرًا في أي خريطة، لأن أحدًا لم يكن يكتب أين تُليت.
 *
 * فيُكتب الموضع هنا لحظة اكتمال الجلسة: أرقام مواضع لا نصوص ولا درجات — وهو أقلّ ما يكفي
 * لقول «هذه الصفحة تُليت اليوم» ولا يكفي لكشف سؤال أحد بعد انتهائه.
 */
export interface RecitedPassageRecord {
  id: string;
  competitionId: string;
  committeeId: string;
  participantId: string;
  sessionId: string;
  surah: number;
  startAyah: number;
  endAyah: number;
  recordedAt: string;
}

export interface QuestionSelection {
  questionSetId: string;
  participantId: string;
  questions: QuestionPoolItem[];
  difficultyVectorScore: number;
  seedCommitmentHash: string;
  fairnessToleranceDelta: number;
  generatedAt: string;
  algorithmVersion?:string; poolVersion?:string; poolSnapshotHash?:string; ruleVersion?:string; constraintHash?:string; publicCommitmentHash?:string; seedReveal?:string; quranSourceManifestId?:string; quranSourceVersion?:string; quranSourcePackageHash?:string; sourceMode?:'CERTIFIED_SOURCE'|'DELIVERY_MUSHAF'; qiraah?:string; rawi?:string; tariq?:string; variantLocusVersion?:string; difficultyMetadataVersion?:string;
  /** مخطّط بذرة السحب الحيّ (انظر `liveDrawSeedBase`)؛ غيابه = المخطّط الأوّل `${competitionId}:${participantId}`. */
  drawSeedScheme?:'MIZAN-DRAW-SEED-2';
  seedSource?:'server_committed'|'client_local';
  /* ---- وضع النطاق (MIZAN-FAIRDRAW-SCOPE-1) ----
     يُملأ حين يقود محرك النطاق السحب. القرعة القديمة تترك هذه الحقول فارغة، وإثباتاتها
     تُتحقَّق بالفرع الموروث كما هي. */
  scopeSignature?:string;
  participantScopeVersion?:number;
  engineVersion?:string;
  /** توقيع نطاق كل خانة، فيُعرف من التدقيق أن السؤال جاء من منطقته لا من غيرها. */
  zoneSignatures?:{index:number;zoneId:string|null;zoneName:string;scopeSignature:string}[];
  /** بصمة حالة الاستعمال لحظة السحب — بها يعيد المدقّق إنتاج القرعة نفسها. */
  usageDigest?:string;
  /** سبب اختيار كل سؤال، بنيويًا لا إنشائيًا. */
  selectionReasons?:import('../lib/question-engine').SelectionReason[];
  /** تفصيل عدالة النموذج وقت السحب. */
  fairness?:FairnessBreakdown;
}

export type JudgeEventType = string;

export interface JudgeEvent {
  id: string;
  /** لجنة الجلسة؛ تُقارَن في القواعد بلجان مطالبات المحكّم. */
  committeeId?: string;
  sessionId: string;
  questionIndex: number;
  judgeId: string;
  judgeName: string;
  timestamp: string; // ISO
  relativeSeconds: number;
  type: JudgeEventType;
  /** Criterion id from the competition's RuleSet. Kept open so each competition owns its scoring schema. */
  criterion: string;
  penalty: number;
  reversed?: boolean;
  notes?: string;
  /**
   * الكلمة التي وقع عندها الخطأ، إن حدّدها المحكّم بالضغط المطوّل على نصّ المصحف.
   * `word` من 1 داخل الآية بتقسيم `splitAyahWords`، و`text` نصّها كما عُرضت — فيقرأ
   * رئيسُ المحكّمين والمعترِضُ السجلَّ بذاته دون إعادة بناء الصفحة. وغيابه عاديّ: العلامة
   * العامة بالأزرار تبقى كما كانت.
   */
  locus?: { surah: number; ayah: number; word: number; text?: string };
}

export interface JudgeSubmission {
  committeeId?: string;
  participantId?: string;
  judgeId: string;
  judgeName: string;
  sessionId: string;
  criterionScores: Record<string, number>;
  totalScore: number;
  eventsCount: number;
  submittedAt: string;
  locked: boolean;
  /** Criterion ids this judge was actually responsible for scoring (specialized/hybrid panels). */
  scoredCriterionIds?: string[];
  /**
   * نسخة المعايير التي قُيِّم بها هذا الإرسال بعينه.
   *
   * المعايير تُعدَّل أثناء المسابقة، وإرسالٌ قُفل على جدولٍ سابق لا يجوز أن يُجمَع بجدولٍ
   * لاحق: حذفُ معيارٍ يُسقط درجةً مُنحت، وإضافةُ معيارٍ تمنح صاحبَ إرسالٍ قديم درجةً
   * كاملة عن بندٍ لم يُقيَّم فيه قط. فتُثبَّت النسخة هنا ويُجمَع كلُّ إرسالٍ بجدوله.
   * غيابها يعني بيانات سابقة لهذا الربط، فتُقرأ بالجدول الحاضر كما كانت تُقرأ.
   */
  ruleSetId?: string;
  ruleSetVersion?: string;
  /** Count of non-reversed penalty events in the session at lock time (used for tie-breaks). */
  sessionPenaltyCount?: number;
  independenceCommitmentHash?: string;
  independenceCommittedAt?: string;
  independenceCommitmentVersion?: 'MIZAN-JUDGE-INDEPENDENCE-v1';
  independenceCommitmentAssurance?: 'client_sha256_commitment'|'server_signed_receipt';
}

export interface AIObservation {
  id: string;
  competitionId: string;
  sessionId: string;
  timestampSeconds: number;
  type: 'omission' | 'insertion' | 'substitution' | 'repetition' | 'hesitation_pause' | 'audio_noise_clipping';
  confidence: 'high' | 'medium' | 'low';
  expectedLocation: string; // e.g. "Al-Baqarah:142"
  detectedHypothesis: string;
  modelIdentifier: string;
  reviewClipStartSec: number;
  reviewClipEndSec: number;
  audioClipUrl?: string;
  flaggedForReview: boolean;
  participantId?:string; capability?:AICapability; model?:string; modelVersion?:string; modelHash?:string;
  qiraah?:string; rawi?:string; tariq?:string; wajh?:string; expectedQuranPosition?:string; observedEvidence?:string|Record<string,unknown>;
  calibratedConfidence?:number; capabilityCertificationState?:AICertificationState; capabilityCertificationVersion?:string;
  benchmarkReference?:string; modelEvidence?:string|Record<string,unknown>; humanReviewState?:'pending'|'confirmed'|'dismissed'|'ambiguous'; humanReviewer?:string; humanDecision?:string;
  audioStart?:number; audioEnd?:number; phonemeSchemaVersion?:string;
}

export interface ReviewCase {
  id: string;
  competitionId: string;
  sessionId: string;
  participantId: string;
  participantCode: string;
  committeeId: string;
  reason: 'judge_variance' | 'ai_high_confidence_alert' | 'audio_dropout' | 'score_outlier' | 'sealed_result_protection' | 'panel_revision_mixed';
  severity: 'high' | 'medium' | 'low';
  timestampSec: number;
  details: string;
  audioClipUrl?: string;
  status: 'pending' | 'confirmed' | 'dismissed' | 'committee_escalation';
  headJudgeDecision?: {
    actor: string;
    action: 'confirmed' | 'dismissed';
    adjustedPenaltyDelta: number;
    notes: string;
    resolvedAt: string;
  };
}

export interface ScoreCalculation {
  sessionId: string;
  participantId: string;
  categoryId: string;
  ruleSetVersion: string;
  judgeSubmissions: JudgeSubmission[];
  rawAverageScore: number;
  droppedScores?: { highest: number; lowest: number };
  finalScore: number;
  memorizationScore: number;
  tajweedScore: number;
  performanceScore: number;
  rank?: number;
  passed: boolean;
  calculatedAt: string;
}

export interface ResultRecord {
  id: string;
  competitionId: string;
  participantId: string;
  participantCode: string;
  participantName: string;
  participantNameArabic: string;
  country: string;
  categoryId: string;
  categoryName: string;
  /** اسم الفئة بالعربية. كانت النتيجة تحمل الاسم الإنجليزي وحده، فيُعرض داخل جدول عربي. */
  categoryNameArabic?: string;
  finalScore: number;
  rank: number;
  /** Aggregated per-criterion score (points) — retained for deterministic tie-breaking. */
  criterionScores?: Record<string, number>;
  /** مجموع الدرجات حسب اختصاص المعيار — يقرؤه كسر التعادل (أولوية الحفظ/التجويد) مهما كانت معرّفات المعايير. */
  specialtyScores?: Record<string, number>;
  /** Total non-reversed penalty events for the participant — used by the fewest_penalties tie-break. */
  penaltyCount?: number;
  status: 'calculated' | 'quality_checked' | 'approved' | 'sealed' | 'published';
  sealMetadata?: {
    sealedBy: string;
    sealedById?: string;
    /**
     * هويةُ المصادقة التي ختمت — لا معرّف سجلّ ميزان.
     *
     * فصلُ المهامّ (من يختم لا ينشر) كان مفروضًا في العميل وحده، وحارسٌ في العميل ليس
     * حارسًا: عميلٌ مزوَّر ينشر ما ختمه. وقواعد Firestore لا تستطيع مقارنة `sealedById`
     * بهوية الطالب لأن الأول معرّف سجلّ (`usr-…`) والثانية `request.auth.uid`. فيُسجَّل
     * الـuid هنا عند الختم، فتقارنه القاعدة وترفض النشرَ من الخاتم نفسه على الخادم.
     */
    sealedByUid?: string;
    sealedAt: string;
    cryptographicChecksum: string;
    dualApprovalBy?: string;
    /**
     * ما الذي يسند هذا الختم فعلًا. الحقل موجود ليُقرأ لا ليُزيَّن: ختمٌ مُوقَّع بمفتاح خادمي
     * وختمٌ ببصمة محلّية ليسا سواءً، وجمعهما تحت كلمة «مختوم» يُخفي الفرق الذي يهمّ.
     */
    assurance?: 'SERVER_SIGNED' | 'SERVER_DIGEST';
    /** بصمة الختم كما أصدرها الخادم، ومعها توقيعه حين يكون مفتاحه مهيّأً. */
    serverSealSha256?: string;
    signatureKeyId?: string;
    /** الدرجة التي ألّفها الخادم من الإرسالات الخام، لا التي حسبها المتصفح. */
    serverComposedScore?: number;
    contributingJudges?: number;
  };
  publishedById?: string;
  publishedAt?: string;
  awardTitle?: 'First Place' | 'Second Place' | 'Third Place' | 'Honorable Mention' | 'Qualified';
  awardTitleArabic?: 'المركز الأول' | 'المركز الثاني' | 'المركز الثالث' | 'تقدير امتياز' | 'مؤهل';
}

export interface AppealRecord {
  id: string;
  competitionId: string;
  participantId: string;
  participantCode: string;
  categoryName: string;
  grounds: 'scoring_miscalculation' | 'audio_interruption' | 'question_scope_dispute';
  reasonText: string;
  status: 'submitted' | 'under_review' | 'accepted' | 'rejected';
  resolutionNotes?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  scoreAdjustmentDelta?: number;
  createdAt: string;
}

export interface Certificate {
  id: string;
  certificateNumber: string; // e.g. MZN-2027-A104-9872
  competitionId: string;
  competitionName: string;
  competitionNameArabic: string;
  organizationName: string;
  organizationNameArabic: string;
  participantId: string;
  participantName: string;
  participantNameArabic: string;
  categoryName: string;
  categoryNameArabic: string;
  score: number;
  rank?: number;
  awardTextArabic: string;
  issueDate: string;
  signatories: { name: string; title: string; signatureUrl?: string }[];
  verificationToken: string;
  verificationUrl: string;
  isAuthentic: boolean;
  qrPayload: string;
  resultId?:string; certificateVersion?:string; resultSealReference?:string; merkleProofId?:string; issuerSignature?:string; issuedTimestamp?:string;
  revocationState?:'ACTIVE'|'REVOKED'; revocationReason?:string; proofPackageHash?:string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  organizationId: string;
  /** Direct managed-identity scope for operator staff. This is not an Organization. */
  operatorId?: string;
  competitionId?: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  humanSummaryArabic: string;
  humanSummaryEnglish: string;
  previousStateHash?: string;
  currentStateHash: string;
  ipAddress?: string;
  deviceInfo?: string;
  requestId?: string;
  sessionId?: string;
  authenticationMethod?: 'password'|'mfa'|'sso'|'demo'|'unknown';
  authenticationAssurance?: 'single_factor'|'mfa'|'federated'|'demo';
  reason?: string;
  sequence?: number;
  assurance?: 'client_hash_chain'|'server_hash_chain'|'external_worm';
}

export interface SimulationResult {
  totalParticipants: number;
  committeesCount: number;
  projectedFinishTime: string;
  averageWaitMinutes: number;
  maxWaitMinutes: number;
  peakBottleneckTimeRange: string;
  bottleneckCommittee: string;
  optimizationAdviceArabic: string;
  optimizationAdviceEnglish: string;
  simulatedHourlyThroughput: { hour: string; processed: number; queueSize: number }[];
}

export interface IncidentRecord {
  id: string;
  competitionId: string;
  type: 'power' | 'network' | 'audio_mic' | 'device' | 'judge_absence' | 'participant_emergency' | 'conflict_routing' | 'security' | 'venue' | 'quran_source_discrepancy' | 'source_hash_mismatch' | 'wrong_riwayah_mapping' | 'variant_locus_error' | 'ai_false_positive_cluster' | 'ai_false_negative_cluster' | 'model_regression' | 'dataset_contamination' | 'annotation_defect' | 'certification_scope_violation';
  severity: 'critical' | 'moderate' | 'low';
  title: string;
  description: string;
  reportedBy: string;
  reportedAt: string;
  /** كم مرة تكرّر هذا العطل بعينه وهو مفتوح. يُعرض مع العنوان بدل صفٍّ مكرَّر. */
  occurrences?: number;
  lastOccurredAt?: string;
  resolvedAt?: string;
  status: 'active' | 'investigating' | 'resolved';
}


// ---- Competition-specific policy engine -------------------------------------------------
// Every competition can define its own registration, workflow, judging, result and privacy
// policies. Defaults are only templates; no policy below is globally hard-coded.

/**
 * شرطٌ تصريحي على إجابات نموذج التسجيل. `field` معرّف حقلٍ آخر أو المشتقّ `age`.
 * يُقيَّم بالمحرّك نفسه في المتصفّح وعلى الخادم (`registration-form.ts`).
 */
export interface RegistrationFieldCondition {
  field: string;
  operator: 'eq' | 'neq' | 'lt' | 'lte' | 'gt' | 'gte' | 'in' | 'not_in' | 'exists' | 'not_exists' | 'contains';
  value?: string | number | boolean | string[];
}

export interface RegistrationFieldDefinition {
  id: string;
  labelArabic: string;
  labelEnglish: string;
  type: 'text' | 'long_text' | 'number' | 'email' | 'phone' | 'date' | 'select' | 'multi_select' | 'country' | 'file' | 'checkbox' | 'consent' | 'section';
  required: boolean;
  visible: boolean;
  options?: { value: string; labelArabic: string; labelEnglish: string }[];
  /** حقلٌ أضافته الجهة (لا يقابل حقلًا أساسيًّا للمتسابق)؛ تُحفظ إجابته في `customAnswers`. */
  custom?: boolean;
  helpArabic?: string;
  helpEnglish?: string;
  /** يظهر الحقل (ويُتحقَّق منه) فقط إذا تحقّقت كل الشروط. */
  visibleWhen?: RegistrationFieldCondition[];
  /** يصير الحقل مطلوبًا إذا تحقّقت كل الشروط (إضافةً إلى `required`). */
  requiredWhen?: RegistrationFieldCondition[];
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  /** تعبيرٌ نمطي بسيط يُتحقَّق به من النصّ (يُرفض ما يتجاوز 200 محرف). */
  pattern?: string;
}

export interface EligibilityCondition {
  id: string;
  field: 'age' | 'country' | 'nationality' | 'gender' | 'previousWinner' | 'document' | 'custom';
  operator: 'eq' | 'neq' | 'lte' | 'gte' | 'in' | 'not_in' | 'exists';
  value: string | number | boolean | string[];
  action: 'reject' | 'review' | 'suggest_category';
  messageArabic: string;
  messageEnglish: string;
}

export interface RegistrationPolicy {
  mode: 'public' | 'invitation' | 'delegation' | 'hybrid';
  accountMode: 'otp' | 'magic_link' | 'password' | 'no_account';
  autoApproveEligible: boolean;
  requireIdentityVerification: boolean;
  requireGuardianForMinors: boolean;
  fields: RegistrationFieldDefinition[];
  eligibility: EligibilityCondition[];
  /** تعديل التسجيل بعد إرساله: ممنوع، أو مسموح حتى إغلاق التسجيل (قبل الحضور). الافتراضي: حتى الإغلاق. */
  editPolicy?: 'never' | 'until_deadline';
  /** رسوم تسجيلٍ تفرضها الجهة على متسابقيها (ليست رسوم اشتراك ميزان). غيابها = تسجيلٌ مجاني. */
  fee?: { amountMinor: number; currency: string; refundable: boolean; noteArabic?: string; noteEnglish?: string };
}

export interface JudgeActionDefinition {
  id: string;
  eventType: JudgeEventType;
  labelArabic: string;
  labelEnglish: string;
  shortArabic: string;
  shortEnglish: string;
  /** RuleSet criterion id, or `custom` for an action not tied to score criteria. */
  criterion: string;
  penalty: number;
  enabled: boolean;
  shortcut?: string;
  icon?: 'error' | 'alert' | 'open' | 'repeat' | 'tajweed' | 'stop' | 'custom';
  requiresNote?: boolean;
}

export interface JudgingPolicy {
  mode: 'all_judges_all_criteria' | 'specialized_judges' | 'hybrid';
  identityVisibility: 'full' | 'code_only' | 'custom';
  /* درجة العتامة في الغرفة العمياء. غيابها يُشتق من identityVisibility حفاظًا على المسابقات القائمة. */
  blindnessLevel?: 'OFF' | 'IDENTITY' | 'ORIGIN' | 'FULL';
  independentUntilLock: boolean;
  scoreEntryMode: 'event_based' | 'direct_score' | 'hybrid';
  actions: JudgeActionDefinition[];
  requireAudioRecording: boolean;
  allowPhysicalJudgePad: boolean;
  allowCertifiedAudioPrompt: boolean;
  silentAiGuardian: boolean;
  aiCanAffectScore: false;
  reviewThreshold: 'strict' | 'balanced' | 'lenient';
  calibrationRequired: boolean;
  reserveJudgeAllowed: boolean;
  directScoreStep?: number;
  /* كل مسابقة تقرر: هل يرى المحكم مجموع الخصم الجاري؟ وهل يُسمح له بالتراجع عن آخر ملاحظة؟
     غياب القيمة يعني السماح (توافق رجعي مع اللوائح القديمة). */
  showRunningScoreToJudge?: boolean;
  allowJudgeUndo?: boolean;
}

export interface QuestionPolicy {
  drawMode: 'fairdraw' | 'pure_random' | 'manual_approved' | 'hybrid';
  participantInitiatedDraw: boolean;
  questionsPerParticipant: number;
  targetDifficulty: number;
  difficultyTolerance: number;
  avoidRepeatWithinRound: boolean;
  diversity: { acrossJuz: boolean; acrossSurah: boolean; mutashabihatBalance: boolean };
  promptMode: 'judge' | 'certified_audio' | 'visual' | 'configurable';
  secureReveal?: { requireParticipantPresence:boolean; judgeApprovalMode:'all_assigned'|'minimum'; minimumApprovals?:number };
  openingPrompt?: { mode:'approved_reference_audio'|'judge'; autoplay:boolean; usageScope:string };
  /**
   * عبارة إنهاء الموضع ثابتة للجميع: «حسبك» وحدها. لا قائمة اختيار ولا تناوب — الجهة تملك
   * مفتاح التنبيه الصوتي فقط. `getCompetitionPolicy` يعيد كتابة العبارة دائمًا إلى «حسبك».
   */
  transitionCue?: { enabled:boolean; phraseArabic:string; phraseEnglish:string; autoAdvanceDelayMs:number; /** @deprecated legacy rotation list; ignored — the phrase is always «حسبك» */ selectedPhraseIndexes?:number[]; /** legacy read-only field; no longer exposed or played */ audioUrl?:string };
}

export interface WorkflowStagePolicy {
  id: string;
  enabled: boolean;
  automated: boolean;
  requiresApproval: boolean;
}

export interface OperationsPolicy {
  deploymentProfile: 'lean' | 'balanced' | 'premium';
  gateStationMode: 'computer_only' | 'touch_kiosk' | 'bring_your_own_device';
  ticketMode: 'digital_only' | 'screen_number' | 'print_optional';
  hardwareStrategy: 'reuse_existing' | 'mixed' | 'dedicated';
  selfCheckIn: boolean;
  kioskCheckIn: boolean;
  exceptionDesk: boolean;
  smartArrivalSlots: boolean;
  autoRouting: boolean;
  publicQueueUsesCodesOnly: boolean;
  offlineContinuity: boolean;
  lateArrivalGraceMinutes: number;
  badgeMode: 'digital' | 'print' | 'both' | 'none';
  fatigueGuardEnabled?: boolean;
  fatigueTargetMinutes?: number;
  fatigueRecommendedBreakMinutes?: number;

  /* ── توزيع المشاركين على اللجان ───────────────────────────────────────────
   * القرار كان مخبوءًا في الشيفرة: أقلّ اللجان عددًا عند مسح البطاقة، بلا خيار. وحين
   * صارت اللجان عشرًا لم يعد قرارًا واحدًا يسع كل المسابقات — فصار سياسةً تُعلن وتُجمَّد
   * وتُدقَّق كبقية السياسات.
   */

  /**
   * متى يُسند المتسابق إلى لجنته.
   * - `ON_ARRIVAL`: لحظة مسح البطاقة (الافتراضي) — يناسب الحضور المتدفّق.
   * - `PRE_ASSIGNED`: خطةٌ تُعتمد قبل اليوم — يناسب الوفود التي تحتاج معرفةً مسبقة.
   * - `WAVES`: موجاتٌ تُوزَّع دفعةً واحدة — يناسب اللجان الكثيرة، لأن الدفعة تسمح
   *   بالتبديل قبل أن يصير الإسناد قرارًا يمسّ الأسبقية.
   * - `BY_CATEGORY`: اللجنة تُختار بالفئة — يناسب القاعة التي تُعلن لجانها على الفئات،
   *   فتُقدَّم اللجنة المكرَّسة لفئة المتسابق على المشتركة، ولا يُسنَد خارج فئته أبدًا.
   */
  distributionMode?: 'ON_ARRIVAL' | 'PRE_ASSIGNED' | 'WAVES' | 'BY_CATEGORY';

  /**
   * حين لا تؤهّل المتسابقَ أيُّ لجنة.
   * - `INCIDENT` (الافتراضي): لا إسناد، وتُفتح حادثة توجيه — العطب يُرى عند البوابة
   *   حيث يمكن إصلاحه، لا عند بدء الجلسة والمتسابق جالس.
   * - `ANY_AVAILABLE`: السلوك القديم — أي لجنة متاحة ولو لم تحكم فئته.
   */
  unmatchedArrivalPolicy?: 'INCIDENT' | 'ANY_AVAILABLE';

  /** هل تُشترط لجنةٌ مؤهَّلة لرواية المتسابق عند الإسناد؟ */
  requireReadingQualifiedPanel?: boolean;

  /**
   * أقصى حصّةٍ لوفدٍ واحد من طابور لجنة (٠–١). يمنع وقوع وفدٍ كامل تحت لجنةٍ واحدة —
   * وهو ما يجعل تفاوت اللجان الذي يقيسه `committee-integrity` أثرًا على وفدٍ بعينه.
   * قيدٌ تفضيليّ: يُخفَّف صراحةً ويُسجَّل حين لا يبقى بديلٌ مؤهَّل.
   */
  delegationShareCap?: number;

  /** أقصى عدد منتظرين في طابور لجنة واحدة. صفرٌ أو غياب = بلا سقف. */
  maxQueueDepth?: number;
}

export interface ResultPolicy {
  visibility: 'immediate' | 'after_committee' | 'after_round' | 'ceremony_only' | 'private_only';
  publicLeaderboard: 'disabled' | 'top_only' | 'full';
  requireDualApprovalToSeal: boolean;
  qualificationRule: 'top_n' | 'minimum_score' | 'custom';
  qualificationValue: number;
  tieBreakRules: string[];
  /**
   * المراكز ونِسَبها والحجب. راجع `lib/award-places.ts`.
   * غيابها يعني الإعداد الافتراضي، ولا يعني غياب المراكز.
   */
  awards?: import('../lib/award-places').AwardPolicy;
}

export interface AppealPolicy {
  enabled: boolean;
  windowHours: number;
  grounds: string[];
  reviewerRole: 'head_judge' | 'committee';
  allowScoreChange: boolean;
}

export interface CertificatePolicy {
  enabled: boolean;
  autoIssue: boolean;
  issueFor: 'all_participants' | 'qualified' | 'winners' | 'custom';
  showScore: boolean;
  showRank: boolean;
  publicVerification: boolean;
  titleArabic?: string;
  titleEnglish?: string;
  awardTextArabic?: string;
  awardTextEnglish?: string;
  verificationBasePath?: string;
  signatories?: { name: string; title: string }[];
}


export interface PrivacyPolicy {
  audioRetentionDays: number;
  documentRetentionDays: number;
  displayParticipantNameOnPublicScreens: boolean;
  allowAiProcessing: boolean;
  allowAnonymousBenchmarking: boolean;
}

export type CompetitionAIPolicyMode='AI_DISABLED'|'AI_AUDIO_QUALITY_ONLY'|'AI_ALIGNMENT_ONLY'|'AI_MEMORIZATION_ADVISORY'|'AI_CERTIFIED_CAPABILITIES_ONLY'|'AI_RESEARCH_SHADOW_MODE';
export interface CompetitionAIPolicy { mode:CompetitionAIPolicyMode; enabledCapabilities?:Partial<Record<AICapability,boolean>>; requireCertifiedScope:boolean; revealOnlyAfterJudgeLock:boolean; }
export interface CompetitionPolicy {
  version: string;
  templateId?: string;
  registration: RegistrationPolicy;
  judging: JudgingPolicy;
  questions: QuestionPolicy;
  operations: OperationsPolicy;
  results: ResultPolicy;
  appeals: AppealPolicy;
  certificates: CertificatePolicy;
  privacy: PrivacyPolicy;
  aiPolicy: CompetitionAIPolicy;
  workflow: WorkflowStagePolicy[];
  terminology?: Record<string, { ar: string; en: string }>;
  updatedAt: string;
  frozenAt?: string;
}

export interface CompetitionTemplate {
  id: string;
  nameArabic: string;
  nameEnglish: string;
  descriptionArabic: string;
  descriptionEnglish: string;
  policy: CompetitionPolicy;
  ruleSets: RuleSet[];
}

export type Permission =
  | 'platform.manage'
  | 'organization.manage'
  | 'competition.create'
  | 'competition.configure'
  | 'competition.publish'
  | 'participant.read'
  | 'participant.edit'
  | 'participant.checkin'
  | 'committee.manage'
  | 'judge.manage'
  | 'judging.submit'
  | 'judging.review'
  | 'result.calculate'
  | 'result.seal'
  | 'result.publish'
  | 'appeal.review'
  | 'certificate.issue'
  | 'audit.read'
  | 'quran.manage'
  | 'operations.manage'
  | 'broadcast.manage'
  | 'identity.invite'
  | 'identity.approve'
  | 'identity.suspend'
  | 'identity.audit'
  | 'participant.pass.reissue'
  | 'session.recover'
  | 'continuity.override';

// ---- Enterprise completion layer ---------------------------------------------------------
export type IntegrationKind = 'email' | 'sms' | 'whatsapp' | 'identity' | 'storage' | 'broadcast' | 'payments' | 'webhook';
export interface IntegrationConfig { id:string; organizationId:string; kind:IntegrationKind; name:string; enabled:boolean; status:'not_configured'|'configured'|'degraded'; secretRef?:string; endpoint?:string; lastCheckedAt?:string; }
export interface NotificationRecord { id:string; competitionId:string; participantId?:string; channel:'in_app'|'email'|'sms'|'whatsapp'|'push'; templateKey:string; locale:string; recipient:string; status:'scheduled'|'queued'|'sent'|'failed'|'cancelled'; attempts:number; createdAt:string; scheduledFor?:string; nextRetryAt?:string; sentAt?:string; error?:string; providerResponse?:string; fallbackChannel?:'in_app'|'email'|'sms'|'whatsapp'|'push'; consentRequired?:boolean; consentSatisfied?:boolean; idempotencyKey:string; }
export interface WebhookSubscription { id:string; organizationId:string; competitionId?:string; event:string; endpoint:string; enabled:boolean; secretRef:string; lastDeliveryStatus?:'success'|'failed'; }
export interface DeviceRecord { id:string; competitionId:string; name:string; type:'kiosk'|'judge_tablet'|'edge_server'|'display'|'printer'|'audio'; role?:'Gate'|'Kiosk'|'JudgeOS'|'Head Judge'|'Operations'|'Waiting Display'|'Committee Display'|'Exception Host'|'Ceremony'|'Broadcast'|'Edge'; zone?:string; committeeId?:string; status:'online'|'offline'|'degraded'|'disabled'|'revoked'; connection?:'online'|'offline'|'local'; lastSeenAt:string; lastSyncAt?:string; softwareVersion:string; sessionExpiresAt?:string; batteryPercent?:number; revokedAt?:string; }
export interface DelegationTravelRecord { id:string; competitionId:string; delegationId:string; participantId?:string; flightNumber?:string; arrivalAirport?:string; arrivalAt?:string; hotel?:string; room?:string; transportStatus:'not_required'|'pending'|'scheduled'|'completed'; companionCount:number; notes?:string; }
/*
 * أثرُ الموافقة.
 *
 * و`version` وحدها لا تكفي منذ صارت الوثائق على ثلاث طبقات (الجهة ← المشغّل ← المنصّة):
 * جهتان كلتاهما «١.٠» لا تُفرَّقان، ولا يُعرف على وثيقة مَن وقّع الموقِّع. فيُكتب معها
 * **الناشر** وطبقتُه ورابطُ الوثيقة وتاريخ سريانها — وهي ما يُحتجّ به يوم النزاع.
 * وتبقى اختيارية لأن أثرًا قديمًا كُتب قبلها لا يُعاد كتابته بأثرٍ رجعيّ.
 */
export interface ConsentRecord { id:string; participantId:string; competitionId:string; kind:'terms'|'privacy'|'audio_recording'|'ai_processing'|'guardian'|'human_review'|'ai_inference'|'ai_validation'|'ai_training'|'scientific_research'|'external_dataset_publication'; version:string; accepted:boolean; acceptedAt:string; guardianName?:string; publisher?:string; publisherLevel?:'organization'|'operator'|'platform'; documentUrl?:string; documentEffectiveDate?:string; }
export interface ImportJobRecord { id:string; competitionId:string; entity:'participants'|'judges'|'delegations'|'categories'|'committees'|'historical_results'; fileName:string; status:'mapping'|'validated'|'dry_run'|'imported'|'failed'|'rolled_back'; totalRows:number; validRows:number; invalidRows:number; duplicateRows?:number; columns?:string[]; mapping:Record<string,string>; errors:{row:number;message:string}[]; warnings?:{row:number;message:string}[]; rollbackToken?:string; importedIds?:string[]; createdAt:string; completedAt?:string; }
export interface ShadowRun { id:string; competitionId:string; mode:'record'|'analyze'|'simulate'|'compare'; status:'draft'|'running'|'completed'; startedAt?:string; completedAt?:string; observations:{type:string;severity:'info'|'medium'|'high';summary:string}[]; }
export interface ParticipantPassportEntry { id:string; participantId:string; competitionId:string; competitionName:string; competitionNameArabic?:string; categoryName:string; categoryNameArabic?:string; year:string; result?:string; certificateNumber?:string; verified:boolean; }
export interface JudgePassportEntry { id:string; judgeId:string; competitionId:string; competitionName:string; role:string; riwayat:string[]; calibrationScore?:number; completedSessions:number; verified:boolean; }
export interface TrainingRun { id:string; competitionId:string; type:'judge_practice'|'operations_dry_run'|'sandbox'; status:'ready'|'running'|'completed'; startedAt?:string; score?:number; notes?:string; }
export interface BackupRecord { id:string; organizationId:string; competitionId?:string; createdAt:string; scope:'competition'|'organization'; checksum:string; status:'ready'|'failed'; sizeLabel:string; /** Local encrypted-at-rest responsibility belongs to the deployment; this payload makes the restore point actually restorable. */ snapshotJson?:string; }
export interface RetentionJob { id:string; competitionId:string; dataType:'audio'|'documents'|'audit'|'participant_pii'; scheduledFor:string; action:'delete'|'anonymize'|'retain'; status:'scheduled'|'completed'|'cancelled'; }
export interface SupportSession { id:string; organizationId:string; competitionId:string; requestedBy:string; approvedBy?:string; reason:string; status:'requested'|'approved'|'active'|'ended'|'rejected'; createdAt:string; updatedAt?:string; expiresAt:string; }
export interface RemoteSessionCheck { id:string; participantId:string; competitionId:string; identity:'pending'|'verified'|'failed'; device:'pending'|'passed'|'failed'; environment:'pending'|'passed'|'review'; networkQuality:'good'|'fair'|'poor'; recordingReady:boolean; suspiciousSignals:string[]; }


export type QuranSourceCertificationState='DEVELOPMENT'|'PENDING_REVIEW'|'CERTIFIED'|'REVOKED';
export interface QuranScientificReview {
  reviewerId:string; reviewerName:string; reviewerRole?:string; decision:'approve'|'reject'; comments?:string; packageHash:string; reviewedAt:string;
}
export interface QuranSourceManifestRecord {
  id:string; organizationId:string;
  // Legacy compatibility fields remain mapped to the scientific state; no parallel source model is created.
  riwaya:string; edition:string; version:string; checksumSha256:string; sourceAuthority:string; reviewerNames:string[]; status:'draft'|'reviewed'|'approved'|'retired'; createdAt:string; approvedAt?:string;
  sourcePublication?:string; sourceEdition?:string; sourceVersion?:string; publicationDate?:string;
  qiraah?:string; imam?:string; rawi?:string; tariq?:string; wajh?:string;
  rasmSystem?:string; dabtSystem?:string; ayahNumberingConvention?:string; surahNumberingConvention?:string; waqfConvention?:string;
  sourceFiles?:{name:string;format:string;sha256:string;sizeBytes?:number}[]; packageHash?:string; checksumAlgorithm?:'SHA-256'; expectedChecksumSha256?:string; checksumVerificationState?:'MATCH'|'MISMATCH'|'NOT_PROVIDED'; contentHash?:string; structuralValidation?:{surahCount:number;ayahCount:number;surahCountValid:boolean;ayahCountProfile?:string;ayahCountValid?:boolean;errors:string[]};
  sourceReference?:string; licenseProvenance?:string; ingestionTimestamp?:string; ingestedBy?:string;
  scientificReviews?:QuranScientificReview[]; scientificReviewNotes?:string; approvalVersion?:string; approvedBy?:string[];
  certificationState?:QuranSourceCertificationState; revocationState?:'ACTIVE'|'REVOKED'; revocationReason?:string; supersededBy?:string;
  historicalUsageReferences?:string[]; usageRestrictions?:string[]; immutable?:boolean; pendingScientificSource?:boolean;
}
export interface QuestionGovernanceRecord {
  questionId:string; competitionId:string; sourceManifestId?:string; expertDifficulty:number; historicalDifficulty?:number; status:'fixture'|'draft'|'reviewed'|'approved'|'retired'; reviewedBy?:string; updatedAt:string;
}
export type AICapability =
  |'audio_quality'|'speech_non_speech'|'surah_alignment'|'ayah_alignment'|'word_alignment'|'quran_position'
  |'memorization_watch'|'omission'|'insertion'|'substitution'|'repetition'|'restart'|'jump'|'hesitation'|'similar_verse_transition'
  |'tajweed_phoneme'|'phoneme_recognition'|'phoneme_substitution'|'phoneme_deletion'|'phoneme_insertion'
  |'makhraj'|'sifat'|'gemination'|'madd'|'madd_duration'|'ghunnah'|'ghunnah_duration'|'ikhfa'|'idgham'|'iqlab'|'izhar'
  |'qalqalah'|'tafkhim'|'tarqiq'|'hamzah_behavior'|'waqf_pause_detection'|'waqf_classification'|'ibtida'|'pause_duration';
export type AICertificationState='RESEARCH'|'BETA'|'PENDING_VALIDATION'|'CERTIFIED'|'SUSPENDED'|'REVOKED'|'UNSUPPORTED';
export interface AICapabilityValidationRecord {
  id:string; organizationId:string; riwaya:string; capability:AICapability; modelName:string; modelVersion:string; datasetName:string; datasetSize:number;
  falsePositiveRate?:number; falseNegativeRate?:number; status:'draft'|'validated'|'certified'|'suspended'; evidenceRef?:string; approvedBy:string[]; updatedAt:string;
  provider?:string; modelHash?:string; qiraah?:string; rawi?:string; tariq?:string; wajh?:string; datasetVersion?:string; benchmark?:string; benchmarkVersion?:string; benchmarkReference?:string;
  phonemeErrorRate?:number; precision?:number; recall?:number; f1?:number; falseAcceptanceRate?:number; falseRejectionRate?:number; diagnosticErrorRate?:number;
  calibrationError?:number; calibrationReference?:string; recommendedReviewThreshold?:number;
  speakerPopulation?:string; ageRange?:string; genderCoverage?:string; nativeNonNativeCoverage?:string; accentCoverage?:string;
  audioEnvironment?:string; noiseRange?:string; deviceClass?:string; samplingRequirements?:string;
  evaluationDate?:string; scientificBoard?:string; approvalVersion?:string; reviewDate?:string; certificationState?:AICertificationState; validationStage?:'RESEARCH'|'LAB_VALIDATION'|'SHADOW_MODE'|'SCIENTIFIC_REVIEW'|'LIMITED_BETA'|'CERTIFIED'; shadowEvidenceRef?:string;
  scopeNotes?:string; reproducibility?:{codeVersion?:string;datasetSplit?:string;seed?:string;evaluationScriptVersion?:string;metricDefinitionsVersion?:string;environment?:string};
}
export interface OperatingCostModel { baselineStaff:number; mizanStaff:number; hoursPerDay:number; days:number; hourlyCost?:number; currency?:string; }
export interface AudioRecordingRecord {
  id: string;
  competitionId: string;
  sessionId: string;
  participantId: string;
  status: 'recording' | 'completed' | 'failed';
  mimeType: string;
  startedAt: string;
  stoppedAt?: string;
  sizeBytes?: number;
  localObjectUrl?: string;
  storageRef?: string;
  checksum?: string;
  quality: 'unknown' | 'good' | 'degraded';
  retentionDays: number;
}


// ---- MIZAN Trust 8 -----------------------------------------------------------------------
// Portable governance primitives. These records are tenant/competition scoped and are designed
// to remain useful even when optional AI, broadcast or cloud integrations are unavailable.

export interface TimeMachineScenarioRecord {
  id:string; competitionId:string; baseTimestamp:string; label:string; nonOfficial:true;
  assumptions:{committeeDelta:number;arrivalRatePerHour:number;absentJudgeIds:string[];networkMode:'normal'|'local_mesh'|'offline'};
  baseline:{committees:number;participantsInScope:number;averageWaitMinutes:number;projectedFinishTime:string;maxWaitMinutes:number};
  alternative:{committees:number;participantsInScope:number;averageWaitMinutes:number;projectedFinishTime:string;maxWaitMinutes:number};
  delta:{averageWaitMinutes:number;finishMinutes:number}; createdAt:string; createdBy:string;
}

export type QuorumActionType='results_seal'|'ceremony_reveal'|'policy_publish'|'emergency_override';
export interface QuorumApproval { actorId:string;actorName:string;actorRole:Role;approvedAt:string; }
export interface QuorumActionRecord {
  id:string; competitionId:string; action:QuorumActionType; entityId:string;
  requiredRoleGroups:Role[][]; distinctActorsRequired:boolean; approvals:QuorumApproval[]; minimumApprovals?:number; authorizedRoles?:Role[];
  status:'pending'|'ready'|'executed'|'cancelled'; requestedAt:string; requestedBy:string; executedAt?:string; executedBy?:string; approvalExpiresAt?:string; revokedApprovalActorIds?:string[]; cryptographicAssurance?:'development_adapter'|'production_threshold'; publicCommitmentHash?:string;
}

export interface InvariantCheckResult {
  key:string; titleArabic:string; titleEnglish:string; status:'pass'|'warning'|'violation'; evidence:string[];
}
export interface InvariantViolationRecord {
  id:string; competitionId:string; invariantKey:string; operation:string; entityType:string; entityId:string;
  actorId:string;actorRole:Role;reason:string;blockedAt:string;evidence?:Record<string,unknown>;
}

export type ScientificEvidenceNodeType='competition_policy'|'rule_set'|'quran_source'|'question'|'fairdraw'|'ai_capability'|'calibration'|'result'|'certificate'|'quorum';
export interface ScientificEvidenceNode {
  id:string;competitionId:string;type:ScientificEvidenceNodeType;label:string;status:string;version?:string;checksum?:string;authority?:string;entityRef:string;createdAt:string;
}
export interface ScientificEvidenceEdge { id:string;competitionId:string;fromNodeId:string;toNodeId:string;relation:string; }

export interface PublicMerkleLeaf { index:number;resultId:string;participantCode:string;leafHash:string; }
export interface PublicResultProofRecord {
  id:string;competitionId:string;resultId:string;verificationVersion:'mizan-merkle-v1';merkleRoot:string;leafIndex:number;
  disclosed:{participantCode:string;categoryId:string;finalScore:number;rank:number;status:string}; disclosureSalt:string;
  proof:{position:'left'|'right';hash:string}[];createdAt:string;
}
export interface PublicResultRootRecord { id:string;competitionId:string;merkleRoot:string;leaves:PublicMerkleLeaf[];resultCount:number;createdAt:string;algorithm:'SHA-256'; }

export interface LocalMeshNodeRecord { deviceId:string;name:string;role?:DeviceRecord['role'];status:'joined'|'stale'|'left';lastSeenAt:string;sequence:number; }
export interface LocalMeshEventRecord {
  id:string;competitionId:string;originDeviceId:string;sequence:number;type:string;payloadHash:string;payload?:Record<string,unknown>;createdAt:string;
  acknowledgedBy:string[];conflictKey?:string;transport?:'local'|'browser_broadcast'|'edge_relay';
}
export interface LocalMeshSessionRecord {
  id:string;competitionId:string;status:'forming'|'active'|'reconciling'|'closed';coordinatorDeviceId?:string;nodes:LocalMeshNodeRecord[];events:LocalMeshEventRecord[];
  conflicts:{id:string;eventIds:string[];reason:string;status:'open'|'resolved';resolution?:string}[];startedAt:string;reconciledAt?:string;
  transportMode?:'journal_only'|'browser_broadcast'|'edge_relay';transportStatus?:'connected'|'unavailable'|'disabled';
}

export type FederationClaimType='identity_verified'|'age_verified'|'delegation_authorized'|'guardian_consent_verified'|'travel_document_verified'|'organization_nomination'|'judge_credential_valid'|'participant_nomination_valid'|'certificate_authentic';
export interface FederationAttestationRecord {
  id:string;organizationId:string;subjectRef:string;subjectKind:'participant'|'delegation';issuer:string;claim:FederationClaimType;value:string;
  issuedAt:string;expiresAt?:string;status:'valid'|'revoked';evidenceDigest:string;signatureRef:string;privacyMode:'claim_only'; scope?:string; revocationEndpoint?:string; evidencePolicy?:string; privacyClassification?:'public_claim'|'restricted_claim'; issuerKeyId?:string; signatureAlgorithm?:string;
}

export interface MizanProtocolPackageRecord {
  id:string;competitionId:string;protocolVersion:'MIZAN-PROTOCOL-1.0';generatedAt:string;generatedBy:string;genomeHash:string;resultRoot?:string;auditHead?:string;
  quranSourceHashes:string[];integrityEnvelopeHashes:string[];evidenceGraphHash?:string;
  manifest:{competitionId:string;organizationId:string;edition:string;policyVersion:string;ruleVersion:string;status:CompetitionStatus;nonSecret:true};
  packageHash:string;verificationStatus:'self_verified'|'verification_failed';
}

// ---- MIZAN Beyond 8 ----------------------------------------------------------------------
// Advanced operational intelligence remains progressive-disclosure only. None of these
// records can mutate an official result without the normal permission/quorum paths.
export interface FlightRecorderEntry {
  id:string; competitionId:string; timestamp:string;
  stream:'operations'|'judging'|'devices'|'incidents'|'ai'|'results'|'appeals'|'trust';
  sourceType:string; sourceId:string; summaryArabic:string; summaryEnglish:string; checksum:string;
}
export interface IntegrityEnvelopeRecord {
  id:string; competitionId:string; participantId:string; sessionId?:string; resultId?:string;
  policyVersion:string; ruleVersion:string; fairDrawHash?:string; judgeSubmissionHashes:string[];
  recordingChecksum?:string; auditHead?:string; resultSealHash?:string; createdAt:string; createdBy:string;
  envelopeHash:string; status:'sealed';
}
export interface ChaosDrillScenario {
  id:string; type:'network'|'judge_absence'|'device'|'audio'|'queue_spike'|'power'|'committee';
  titleArabic:string; titleEnglish:string; expectedSafeguard:string; passed:boolean; evidence:string;
}
export interface ChaosDrillRecord {
  id:string; competitionId:string; nonOfficial:true; createdAt:string; createdBy:string;
  scenarios:ChaosDrillScenario[]; readinessScore:number; status:'completed';
}
export interface AccessibilityProfileRecord {
  id:string; userId:string; competitionId:string; source:'system_preference'|'user';
  textScale:'normal'|'large'; touchScale:'normal'|'xl'; contrast:'system'|'high'; motion:'system'|'reduced'; audioCues:boolean;
  updatedAt:string;
}
export interface CommitteeElasticityRecommendation {
  id:string; competitionId:string; createdAt:string; createdBy:string;
  sourceCommitteeId?:string; targetCommitteeId?:string; participantIds:string[];
  reasonArabic:string; reasonEnglish:string; constraintsChecked:string[];
  status:'proposed'|'approved'|'dismissed'; approvedAt?:string; approvedBy?:string;
}
export interface JourneyPassRecord {
  id:string; competitionId:string; participantId:string; participantCode:string; version:'MZ1';
  payload:string; checksum:string; issuedAt:string; status:'active'|'revoked'; validFrom?:string; expiresAt?:string; credentialId?:string; issuer?:string; categoryEntitlement?:string; signature?:string; signatureAlgorithm?:string; issuerPublicKeyJwk?:JsonWebKey; signatureAssurance?:'development_per_credential'|'production_issuer_key'; revocationVersion?:number; usedAt?:string;
  lineageId?:string; generation?:number; reissuedFromId?:string; revokedAt?:string; revocationReason?:string;
}



// ---- Identity, credential recovery, and continuity governance --------------------------------
export type IdentityAccountStatus='INVITED'|'ACTIVE'|'SUSPENDED'|'REVOKED';
export interface IdentityAccountRecord { id:string;firebaseUid?:string;email:string;displayName:string;organizationId:string;status:IdentityAccountStatus;createdAt:string;createdBy:string;activatedAt?:string;suspendedAt?:string;revokedAt?:string;lastAuthenticatedAt?:string;mfaRequired:boolean;identityAssurance:'PENDING'|'FIREBASE'|'FEDERATED_SSO'|'DEMO'; }
export interface RoleGrantRecord { id:string;accountId:string;role:Role;organizationId:string;competitionId?:string;committeeId?:string;status:'PENDING_APPROVAL'|'ACTIVE'|'SUSPENDED'|'REVOKED'|'EXPIRED';requestedAt:string;requestedBy:string;approvedAt?:string;approvedBy?:string;validFrom?:string;expiresAt?:string;reason:string;dualApprovalRequired:boolean; }
export interface IdentityInvitationRecord { id:string;email:string;displayName:string;organizationId:string;requestedRole:Role;competitionId?:string;committeeId?:string;status:'PENDING_APPROVAL'|'READY'|'ACCEPTED'|'EXPIRED'|'REVOKED';createdAt:string;createdBy:string;approvedAt?:string;approvedBy?:string;expiresAt:string;activationTokenHash?:string;acceptedAt?:string;accountId?:string; }
export interface AuthSessionRecord { id:string;accountId:string;firebaseUid?:string;organizationId:string;competitionId?:string;role:Role;deviceId:string;deviceName?:string;openedAt:string;lastSeenAt:string;expiresAt:string;status:'ACTIVE'|'ENDED'|'REVOKED'|'CONFLICT_BLOCKED';authenticationAssurance:'SINGLE_FACTOR'|'MFA'|'FEDERATED'|'DEMO';ipHint?:string; }
export interface PassReissueRecord { id:string;competitionId:string;participantId:string;oldCredentialIds:string[];newCredentialId:string;lineageId:string;generation:number;reason:'LOST'|'DAMAGED'|'SECURITY'|'NAME_CORRECTION'|'OTHER';identityVerification:'PHOTO_ID'|'PASSPORT'|'PARTICIPANT_PROFILE'|'DELEGATION_CONFIRMATION'|'MANUAL_EXCEPTION';requestedAt:string;requestedBy:string;status:'ISSUED'|'CANCELLED';revocationEpoch:number; }
export interface ParticipantCredentialLineageRecord { id:string;competitionId:string;participantId:string;lineageId:string;latestGeneration:number;latestCredentialId:string;revocationEpoch:number;updatedAt:string;updatedBy:string; }
export type SessionContinuityPhase='BEFORE_REVEAL'|'REVEALED_NOT_STARTED'|'RECITING'|'BETWEEN_QUESTIONS'|'JUDGES_LOCKING'|'PANEL_LOCKED'|'COMPLETED';
export interface SessionCheckpointRecord { id:string;competitionId:string;sessionId:string;participantId:string;committeeId:string;phase:SessionContinuityPhase;questionIndex:number;questionCommitmentHash?:string;questionRevealed:boolean;durationSeconds:number;eventIds:string[];lockedJudgeIds:string[];sequence:number;createdAt:string;createdBy:string;checkpointHash:string;previousCheckpointHash?:string;assurance:'client_hash_chain'|'edge_persisted'|'server_persisted'; }
export interface ContinuityIncidentRecord { id:string;competitionId:string;sessionId:string;participantId:string;type:'POWER_LOSS'|'NETWORK_LOSS'|'DEVICE_FAILURE'|'BROWSER_CRASH'|'AUDIO_FAILURE'|'VENUE_EVACUATION'|'UNKNOWN';occurredAt:string;reportedBy:string;lastCheckpointId?:string;status:'OPEN'|'RECOVERING'|'RESOLVED'|'ESCALATED';notes?:string; }
export interface SessionRecoveryRecord { id:string;competitionId:string;sessionId:string;participantId:string;incidentId:string;checkpointId?:string;decision:'RESUME_SAME_SESSION_SAME_QUESTION'|'RESUME_SAME_SESSION_NEXT_QUESTION'|'RESTORE_LOCKED_PANEL'|'HEAD_JUDGE_ADJUDICATION'|'FULL_RETEST_LAST_RESORT';reason:string;preserveRevealedQuestion:boolean;preserveLockedJudgeSubmissions:boolean;createdAt:string;createdBy:string;approvedByHeadJudge?:string;secondApprovedBy?:string;retestSessionId?:string;originalSessionPreserved?:boolean;status:'PROPOSED'|'APPLIED'|'REJECTED'; }
export interface AuditLedgerSealRecord { id:string;competitionId:string;createdAt:string;createdBy:string;eventCount:number;headHash:string;firstEventId?:string;lastEventId?:string;assurance:'client_hash_chain'|'server_hash_chain'|'external_worm';verificationState:'VERIFIED'|'FAILED'; }

// ---- Scientific foundation + Next Generation merge records -------------------------------
export interface QuranSourceContentRecord { id:string;organizationId:string;sourceManifestId:string;packageHash:string;contentHash:string;sourceFileHash:string;sourceFormat:string;verseCount:number;surahCount:number;rows:{surah:number;ayah:number;text:string}[];importedAt:string;immutable:boolean; }
export interface QiraatGraphNode {
  qiraahId:string; qiraah:string; imam:string; rawiId:string; rawi:string; tariqIds:string[]; allowedWujuh:string[]; canonical:boolean; sourceStatus:'AVAILABLE_CANDIDATE'|'PENDING_SCIENTIFIC_SOURCE'; sourceManifestId?:string;
}
export interface VariantLocusRecord { id:string;sourceManifestId?:string;surah:number;ayah:number;wordPosition?:number;baseReading?:string;alternateReading?:string;qiraah:string;rawi:string;tariq?:string;allowedWajh?:string;pronunciationEvidenceRef?:string;rasmEvidenceRef?:string;scientificNote?:string;version:string;approvalState:'DEVELOPMENT'|'PENDING_REVIEW'|'CERTIFIED'|'REVOKED'; }
export interface QuranReferenceAudioRecord { id:string;organizationId:string;reciter:string;qiraah:string;rawi:string;tariq?:string;surah:number;ayahStart:number;ayahEnd:number;recordingSource:string;recordingDate?:string;audioFormat:string;sampleRate?:number;channels?:number;fileHash:string;audioUrl?:string;ayahTimings?:{ayah:number;startMs:number;endMs:number}[];approvalState:'REFERENCE'|'PENDING_REVIEW'|'APPROVED_REFERENCE'|'REVOKED';reviewer?:string;usageScope:string[];licenseProvenance?:string; }
export interface QuranCrossCheckRecord { id:string;organizationId:string;sourceManifestId:string;sourcePackageHash:string;referenceAuthority:string;referenceVersion?:string;referenceHash?:string;status:'MATCH'|'DIFFERENCE'|'UNVERIFIED';differenceCount:number;differences:{surah:number;ayah:number;level:'TEXT'|'CHARACTER'|'DIACRITIC'|'WAQF_MARKER'|'UNVERIFIED';left:string;right:string;offset?:number}[];createdAt:string;createdBy:string; }
export interface QuranPhonemeEvidenceRecord { schemaVersion:string; phoneme:string; allophone?:string; gemination?:boolean; durationMs?:number; madd?:{kind?:string;durationMs?:number;relativeUnits?:number}; nasalization?:boolean; emphasis?:boolean; voicing?:string; articulationContext?:string; pauseBehavior?:string; readingSpecificRealization?:string; boundaryConfidence?:number; }
export interface ScientificAdjudicationCaseRecord { id:string;organizationId:string;datasetId:string;capability:AICapability;sampleRef:string;expertLabels:{reviewerId:string;label:string;reasoningCode?:string;createdAt:string}[];status:'OPEN'|'ADJUDICATED';finalGoldLabel?:string;adjudicatedBy?:string;adjudicatedAt?:string; }
export interface ScientificImpactReportRecord { id:string;organizationId:string;kind:'QURAN_SOURCE_REVOCATION'|'AI_CAPABILITY_SUSPENSION'|'MODEL_CHANGE'|'DATASET_REVOCATION';entityId:string;reason:string;futureUseBlocked:boolean;affectedCompetitionIds:string[];affectedHistoricalRecordIds:string[];createdAt:string;createdBy:string; }
export interface ScientificDatasetRecord { id:string;organizationId:string;name:string;version:string;purpose:string;source:string;license?:string;consent:string[];recordingProvenance:string;qiraah:string;rawi:string;tariq?:string;speakerCount:number;utteranceCount:number;hours:number;ageDistribution?:string;genderCoverage?:string;nativeNonNativeDistribution?:string;accentDistribution?:string;deviceDistribution?:string;environmentDistribution?:string;annotationSchema:string;annotationVersion:string;annotators:string[];annotatorQualifications:string[];blindAnnotation:boolean;interRaterAgreement?:number;adjudicationMethod?:string;goldLabelMethod?:string;trainSplit:string;validationSplit:string;testSplit:string;speakerLeakageChecked:boolean;contentLeakageChecked:boolean;datasetHash:string;status:'RESEARCH'|'VALIDATION'|'APPROVED_BENCHMARK'|'REVOKED'; }
export interface BenchmarkRunRecord { id:string;organizationId:string;modelName:string;modelVersion:string;capability:AICapability;qiraah:string;rawi:string;tariq?:string;datasetId:string;datasetVersion:string;benchmark:string;benchmarkVersion:string;ranAt:string;metrics:{phonemeErrorRate?:number;precision?:number;recall?:number;f1?:number;falseAcceptanceRate?:number;falseRejectionRate?:number;diagnosticErrorRate?:number;sensitivity?:number;specificity?:number;calibrationError?:number;expectedCalibrationError?:number};calibrationCurve?:{lower:number;upper:number;count:number;meanConfidence:number;observedAccuracy:number}[];groupMetrics?:Record<string,Record<string,number>>;confusionMatrix?:number[][];reproducibility:{codeVersion:string;split:string;seed:string;evaluationScriptVersion:string;metricDefinitionsVersion:string;environment?:string};status:'COMPLETED'|'INVALIDATED'; }
export interface PolicyCompilerEvidence { id:string;sourceFileName:string;sourceType:'pdf'|'docx'|'text'|'form'|'genome';page?:number;lineStart?:number;lineEnd?:number;excerpt:string; }
export interface PolicyCompilerRule { id:string;category:string;summary:string;genomePath:string;proposedValue:unknown;confidence:'HIGH'|'MEDIUM'|'LOW';state:'UNDERSTOOD'|'NEEDS_REVIEW'|'CONFLICT';evidenceIds:string[]; }
export interface PolicyCompilationRecord { id:string;competitionId:string;sourceFileName:string;sourceType:'pdf'|'docx'|'text'|'form'|'genome';sourceHash:string;createdAt:string;createdBy:string;state:'EXTRACTED'|'DRAFT'|'REVIEWED'|'SIMULATED'|'PUBLISHED'|'REJECTED';rules:PolicyCompilerRule[];evidence:PolicyCompilerEvidence[];proposedPolicyVersion:string;humanApprovedBy?:string;simulatedAt?:string;simulationHash?:string;simulationSummary?:{blockers:number;reviews:number;infos:number};publishedAt?:string;publishedGenomeVersion?:string; }
/*
 * `owner` — مَن يملك إصلاح هذا التعارض.
 *
 * بعض ما يكشفه الرادار ليس عطبًا في مسابقة الجهة بل نقصًا في تسليم منصّة ميزان: نصُّ
 * روايةٍ لم يُسلَّم بعد، وجسرُ مواضعَ ناقص، وقدرةُ ذكاءٍ غير معتمدةٍ لرواية. الجهة لا
 * تملك من أمر هذه شيئًا، فعرضُها عليها قلقٌ بلا فعل — ولافتةُ عطبٍ تُقرأ حكمًا على
 * منتجٍ اشترته.
 *
 * فيُسمَّى المالك صراحةً في السجلّ نفسه لا يُستنتج من `fixTarget`، وتُخفى بنود المنصّة
 * عن كل دورٍ سوى مالكها. والإخفاء عرضٌ لا حذف: البند يبقى في السجلّ، ويُقرأ في شاشة
 * المنصّة — فمن يملك إصلاحه يراه.
 */
export interface ContradictionIssueRecord { id:string;competitionId:string;severity:'BLOCKER'|'REVIEW'|'INFO';kind:'logical'|'scientific'|'privacy'|'operational'|'resource'|'permission'|'publication'|'blind_judging'|'qiraah_ai'|'certificate';title:string;why:string;affectedWorkflow:string;titleAr?:string;whyAr?:string;flowAr?:string;evidence:string[];fixTarget:'competition_dna'|'field'|'trust'|'privacy'|'none';owner?:'platform'|'organizer'; }
export interface CeremonyVaultRecord { id:string;competitionId:string;resultPackageHash:string;encryptedPayload?:string;encryptionAlgorithm?:string;keyManagement:'development_adapter'|'production_external_kms';quorumActionId:string;status:'SEALED'|'READY'|'REVEALED'|'REVOKED';createdAt:string;revealTimestamp?:string;publicCommitmentHash:string; }
export interface DisasterPackRecord { id:string;competitionId:string;version:string;createdAt:string;createdBy:string;packageHash:string;encryptedPayload:string;encryptionMode:'development_adapter'|'production_kms';contentsManifest:string[];status:'EXPORTED'|'VERIFIED'|'RESTORE_TESTED'|'REVOKED';verifiedAt?:string;restoreTestedAt?:string; }
export interface DeviceReassignmentRecord { id:string;competitionId:string;failedDeviceId:string;spareDeviceId:string;fromRole?:DeviceRecord['role'];toRole:DeviceRecord['role'];requiredCachedState:string[];status:'PROPOSED'|'APPROVED'|'DISMISSED'|'APPLIED'|'BLOCKED';reason:string;createdAt:string;decidedAt?:string;decidedBy?:string; }
export interface JudgeFatigueRecommendationRecord { id:string;competitionId:string;committeeId:string;continuousMinutes:number;sessions:number;timeSinceBreakMinutes:number;recommendedBreakMinutes:number;policyTargetMinutes:number;message:string;status:'RECOMMENDED'|'APPROVED'|'DISMISSED'|'DISABLED';createdAt:string; }
export interface FairDrawProofRecord {
  id:string;competitionId:string;questionSetId:string;algorithmVersion:string;ruleVersion:string;poolVersion:string;poolSnapshotHash:string;constraintHash:string;seedCommitmentHash:string;publicCommitmentHash:string;secretSeed?:string;selectionIds:string[];status:'COMMITTED'|'REVEALED'|'VERIFIED';createdAt:string;revealedAt?:string;
  participantReading?:string; qiraah?:string; rawi?:string; tariq?:string; variantLocusVersion?:string; difficultyMetadataVersion?:string; quranSourceManifestId?:string; quranSourcePackageHash?:string;
  constraints?:{questionsPerParticipant:number;targetDifficulty:number;difficultyTolerance:number;diversity:CompetitionPolicy['questions']['diversity'];maxJuz?:number;excludedIds?:string[]};
  /* إثبات وضع النطاق: بصمة نطاق المتسابق ونسخته وتوقيع كل منطقة. بها يتحقق المدقّق من أن
     كل سؤال جاء من نطاق صاحبه ومن منطقته، دون أن يُكشف له نص السؤال. */
  scopeSignature?:string; participantScopeVersion?:number;
  zoneSignatures?:{index:number;zoneId:string|null;zoneName:string;scopeSignature:string}[];
  eligiblePoolSnapshot?:{id:string;riwaya:string;surahNumber:number;startAyah:number;endAyah:number;juzNumber:number;difficultyRating:number;mutashabihatDensity:QuestionPoolItem['mutashabihatDensity'];tajweedComplexity:QuestionPoolItem['tajweedComplexity']}[];
  verificationStatement?:string;
}
export interface FederationTrustRecord { id:string;organizationId:string;issuer:string;issuerKeyId?:string;trusted:boolean;claimScopes:FederationClaimType[];updatedAt:string;updatedBy:string; }
export interface CompetitionBenchmarkRecord { id:string;competitionId:string;metric:string;value:number;basis:'OBSERVED'|'ESTIMATE'|'EXTERNAL_BENCHMARK';cohortSize:number;peerGroup?:string;minimumCohortSize:number;createdAt:string; }
export interface RehearsalCheckRecord { id:string;name:string;status:'PASS'|'WARNING'|'FAIL';impact:string;evidence:string[];fix?:string; }
export interface RehearsalRecord { id:string;competitionId:string;nonOfficial:true;startedAt:string;completedAt:string;createdBy:string;checks:RehearsalCheckRecord[];status:'PASS'|'PASS_WITH_WARNINGS'|'FAIL';reportHash:string;signedReport?:string; }

export interface QuestionRevealGateRecord {
  id:string;competitionId:string;sessionId:string;participantId:string;committeeId:string;questionIndex:number;
  participantPresence:{verified:boolean;verifiedAt?:string;verifiedBy?:string;method?:'participant_pass'|'manual_visual_confirmation'};
  requiredJudgeIds:string[];approvals:{judgeId:string;judgeName:string;approvedAt:string}[];
  status:'SEALED'|'READY'|'REVEALED'|'CANCELLED';createdAt:string;revealedAt?:string;
  questionCommitmentHash:string;quranSourcePackageHash?:string;
  revealAssurance:'development_client_gate'|'operational_panel_gate'|'production_server_escrow';
}
export interface QueueTransferRecord {
  id:string;competitionId:string;sourceCommitteeId:string;targetCommitteeId:string;participantIds:string[];
  mode:QueueTransferMode;reason:string;requestedAt:string;requestedBy:string;
  status:'APPLIED'|'REJECTED';changes:{participantId:string;previousOrderKey:number;nextOrderKey:number;originalQueueNumber?:number}[];
  /** نقلٌ إلى لجنةٍ لا تحكم فئة المتسابق — استثناءٌ يُوقَّع ولا يقع صامتًا. */
  crossCategoryException?:boolean;
  /** ما عوّضه العدل لكلٍّ منهم: انتظاره السابق، وموضعه لولا التعويض، وموضعه به. */
  equity?:{participantId:string;waitedMinutes:number;positionIfAppended:number;fairPosition:number}[];
}

/**
 * كيف يُرتَّب المنقول في طابوره الجديد.
 * - `PRESERVE_ORIGINAL_TURN`: بالدمج على رقم الوصول الأصلي.
 * - `MOVE_TO_END`: آخر الطابور، تنازلٌ صريح.
 * - `EQUITY_BY_WAITING_TIME`: بما انتظره فعلًا — يتقدّم على من انتظر أقلّ منه. يخالف
 *   ترتيب الوصول عمدًا، فلا يقع إلا بعرضٍ بالأرقام وسببٍ مكتوب.
 */
export type QueueTransferMode='PRESERVE_ORIGINAL_TURN'|'MOVE_TO_END'|'EQUITY_BY_WAITING_TIME';

// ---- Global Integrity Protocol / next-generation judging integrity -----------------------
export interface CompetitionBlackBoxRecord { id:string;competitionId:string;createdAt:string;eventCount:number;streams:string[];genesisHash:string;headHash:string;timelineHash:string;verificationState:'VERIFIED'|'FAILED';assurance:'client_hash_chain'|'server_evidence_ledger'|'external_worm'; }
export interface FairnessCourtScenario { id:string;label:string;kind:'REMOVE_JUDGE'|'TIEBREAK_VARIANT'|'DROP_EXTREME'|'REWEIGHT_ALLOWED';baselineRank:string[];scenarioRank:string[];rankChanges:number;winnerChanged:boolean;notes:string; }
export interface FairnessConstitutionalCourtRecord { id:string;competitionId:string;createdAt:string;resultSetHash:string;status:'STABLE'|'REVIEW';scenarios:FairnessCourtScenario[];maximumRankMovement:number;winnerChangedInAnyPermittedScenario:boolean;nonOfficial:true; }
export interface AcousticVenuePassportRecord { id:string;competitionId:string;venueZone:string;deviceId?:string;createdAt:string;createdBy:string;policyVersion:string;measurements:{noiseFloorDb?:number;clippingPercent?:number;packetLossPercent?:number;sampleRate?:number;echoScore?:number;snrDb?:number};checks:{id:string;label:string;status:'PASS'|'REVIEW'|'FAIL';observed?:number;threshold?:number;unit?:string}[];status:'PASS'|'PASS_WITH_WARNINGS'|'FAIL';scopeNote:string; }
export interface RecitationDigitalTwinRecord { id:string;competitionId:string;sourceManifestId:string;sourcePackageHash:string;qiraah:string;rawi:string;tariq?:string;wajh?:string;surah:number;ayahStart:number;ayahEnd:number;variantLocusIds:string[];allowedWujuh:string[];phonemeSchemaVersion?:string;expectedSequenceHash:string;createdAt:string;state:'SOURCE_BOUND'|'PENDING_SCIENTIFIC_ENRICHMENT'; }
export interface MutashabihatTrapRecord { id:string;competitionId:string;sourceManifestId:string;qiraah:string;rawi:string;tariq?:string;expected:{surah:number;ayah:number};possible:{surah:number;ayah:number};similarityEvidence:{kind:'TEXTUAL'|'VARIANT_LOCUS'|'EXPERT';score?:number;reference?:string};status:'REVIEW_MAP'|'APPROVED';createdAt:string;approvedBy?:string; }
export interface MultiRiwayahRoutingDecisionRecord { id:string;competitionId:string;participantId:string;participantReading:string;createdAt:string;candidates:{committeeId:string;eligible:boolean;score:number;reasons:string[]}[];selectedCommitteeId?:string;status:'ROUTED'|'NO_ELIGIBLE_COMMITTEE';explanation:string; }
export interface BlindChamberLiftRecord { id:string;competitionId:string;sessionId:string;participantId:string;level:'OFF'|'IDENTITY'|'ORIGIN'|'FULL';createdAt:string;revealedBy:string;revealedAt:string;judgeLocks:{judgeId:string;locked:boolean;lockedAt?:string}[];judgeCount:number;unlockedCount:number;allLockedBeforeReveal:boolean;proofHash:string;assurance:'client_sha256_commitment';status:'PROVEN'|'UNPROVEN'; }
export interface AppealCapsuleSection { kind:string;ref:string;titleArabic:string;leafHash:string;disclosed:Record<string,unknown>; }
export const APPEAL_CAPSULE_VERSION='MZ-APPEAL-2';
export interface AppealCapsuleRecord { id:string;competitionId:string;participantId:string;appealId?:string;createdAt:string;createdBy:string;privacyScope:'APPEAL_PANEL_ONLY';evidenceRefs:string[];includedKinds:string[];excludedKinds:string[];capsuleHash:string;status:'READY'|'REVOKED';capsuleVersion?:string;sections?:AppealCapsuleSection[];merkleRoot?:string;merkleProofs?:{ref:string;proof:{position:'left'|'right';hash:string}[]}[];auditHeadHash?:string;policyVersion?:string;policyHash?:string;ruleSetVersion?:string;ruleSetHash?:string;withheldNoteArabic?:string; }
export interface BlindAnchorCalibrationRecord { id:string;competitionId:string;rehearsalId?:string;anchorSetVersion:string;createdAt:string;nonOfficial:true;judgeCount:number;aggregateMedianDeviation:number;aggregateAgreementRate:number;committeeSummaries:{committeeId:string;sampleCount:number;medianDeviation:number;agreementRate:number;status:'CALIBRATED'|'REVIEW'}[];individualRankingProhibited:true; }
export interface IntegrityEntropySignalRecord { id:string;competitionId:string;createdAt:string;windowStart:string;windowEnd:string;signals:{kind:'REPEATED_TRANSFER'|'REVEAL_PATTERN'|'DEVICE_CHURN'|'EXCEPTION_CLUSTER'|'REISSUE_CLUSTER'|'RETEST_CLUSTER';entityRef:string;count:number;baseline?:number;severity:'INFO'|'REVIEW'|'HIGH';explanation:string}[];status:'CLEAR'|'REVIEW';accusationProhibited:true; }
export interface ScientificCircuitBreakerRecord { id:string;organizationId:string;competitionId?:string;createdAt:string;createdBy:string;triggerType:'QURAN_SOURCE'|'AI_CAPABILITY'|'DATASET'|'BENCHMARK'|'REFERENCE_AUDIO';triggerRef:string;reason:string;affectedCapabilities:string[];affectedCompetitionIds:string[];action:'SUSPEND_FUTURE_USE'|'REVOKE_FUTURE_USE';historicalRecordsRewritten:false;status:'ACTIVE'|'RESOLVED';resolvedAt?:string;resolvedBy?:string; }
export interface MizanIntegrityPassportRecord { id:string;competitionId:string;createdAt:string;competitionName:string;protocolVersion:string;publicClaims:{quranSourceAuthority?:string;quranSourcePackageHash?:string;fairDrawAlgorithm?:string;fairDrawCommitment?:string;rehearsalStatus?:string;quorumPolicy?:string;resultRootHash?:string;certificateVerifier?:string;auditAssurance?:string};privacy:{participantIdentities:false;judgeScores:false;rawAudio:false};passportHash:string;signatureRef?:string;status:'DRAFT'|'ISSUED'|'REVOKED'; }

// ---- MIZAN next integrity surface ----------------------------------------------------------
export interface WitnessModeRecord { version?:1|2;id:string;competitionId:string;organizationId:string;actionType:'QUESTION_REPLACEMENT'|'FULL_RETEST'|'PASS_REISSUE'|'EMERGENCY_UNSEAL'|'RESULT_OVERRIDE';targetRef:string;reason:string;initiatedBy:string;createdAt:string;expiresAt:string;requiredWitnesses:number;allowedWitnessRoles?:string[];requireDistinctRoles?:boolean;attestations:{uid:string;role:string;attestedAt:string;evidenceRef?:string;previousHash?:string;attestationHash?:string}[];state:'PENDING'|'READY'|'EXPIRED'|'REVOKED';commitmentHash:string;evidenceHash?:string; }
export interface IntegrityCinemaScene { id:string;timestamp:string;kind:'ARRIVAL'|'QUEUE'|'QUESTION'|'JUDGING'|'CONTINUITY'|'RESULT'|'AUDIT'|'INCIDENT';titleArabic:string;titleEnglish:string;evidenceRefs:string[];sceneHash:string; }
export interface IntegrityCinemaRecord { id:string;competitionId:string;createdAt:string;blackBoxHeadHash?:string;sceneCount:number;scenes:IntegrityCinemaScene[];cinemaHash:string;privacySafe:true;status:'READY'|'REVIEW'; }
export interface CertifiedVenueSealRecord { id:string;competitionId:string;venueZone:string;createdAt:string;createdBy:string;acousticPassportId?:string;checks:{id:string;labelArabic:string;labelEnglish:string;status:'PASS'|'REVIEW'|'FAIL';evidence?:string}[];status:'CERTIFIED_READY'|'READY_WITH_REVIEW'|'NOT_READY';baseline:{deviceFingerprint:string;softwareFingerprint:string;audioFingerprint?:string;sourcePackageHash?:string;edgeCheckpoint?:string};sealHash:string;invalidatedAt?:string;invalidatedReason?:string; }
export interface ExposureRadiusSnapshot { sessionId:string;competitionId:string;allowedRecipientCount:number;uniqueExposedRecipients:number;unexpectedRecipientCount:number;unexpectedRecipientIds:string[];withinConfiguredRadius:boolean;questionExposureCounts:{questionIndex:number;uniqueRecipients:number;totalReveals:number}[]; }
export interface QuestionCustodyCorridorSnapshot { sessionId:string;competitionId:string;participantPresent:boolean;state:string;plaintextIncluded:false;questions:{questionIndex:number;commitmentHash:string;state:'SEALED'|'PRESENCE_VERIFIED'|'QUORUM_PENDING'|'RELEASED';approved:number;required:number;exposureCount:number}[]; }
