import { useEffect, useMemo } from 'react';
import { IS_DEMO_SESSION, useAppStore } from '../lib/store';
import { auth } from '../lib/firebase';
import { installNativeLiveActivityBridge } from './nativeLiveActivity';
import { installNativeWidgetBridge } from './nativeWidget';
import { getCompetitionPolicy } from '../lib/competition-config';
import { buildNativeSnapshot, stageOfStatus, type SnapshotExtras } from './nativeSnapshot';
import { clearNativeData, registerNativeDataActions, setNativeDataPart } from './nativeData';
import { describeScope, scopeAyahCount, scopeMetrics } from '../lib/quran-scope';
import { categoryScopeOf } from '../lib/scope-engine';
import { describeStanding, normalizeAwardPolicy, resolveAwards } from '../lib/award-places';
import { incidentTitle } from '../lib/incident-language';
import { reviewReasonLabel } from '../lib/ui-language';
import { isAppleNativeShell } from '../lib/appleNativeShell';
import { androidLiveFcmPlugin } from './androidLiveActivity';
import { onAuthStateChanged } from 'firebase/auth';
import { androidGlancePlugin, enrollGlance, watchGlanceAccount } from './androidWidgets';

/*
 * ينشر للغلاف الأصلي لقطة القراءة (nativeSnapshot.ts) للدور الداخل. بلا واجهة. داخل تطبيق Apple فقط،
 * ويؤخّر النشر قليلًا حتى لا يعيد حساب اللقطة مع كل تغيير صغير في المخزن.
 */
export function NativeDataPublisher({ ar }: { ar: boolean }) {
  const store = useAppStore();
  const native = isAppleNativeShell();
  const { currentUser, competition, competitions, participants, committees, judges, results, certificates } = store;
  const policy = useMemo(() => (competition ? getCompetitionPolicy(competition) : null), [competition]);

  const mine = currentUser.role === 'participant'
    ? participants.find(p => p.competitionId === competition.id && String(p.email || '').toLowerCase() === currentUser.email.toLowerCase())
    : undefined;
  const myResult = mine ? results.find(r => r.competitionId === competition.id && r.participantId === mine.id) : undefined;
  const queue = mine ? store.getQueueEstimate(mine.id) : null;
  const admin = ['comp_admin', 'org_admin', 'ops_manager', 'super_admin', 'operator_owner', 'operator_admin'].includes(currentUser.role);

  /*
   * ما تحسبه الصفحة نفسها بمكتباتها لتعرضه — النطاق، والمركز بالمسطرة المعلنة، و«ابدأ من هنا»،
   * و«ما يحتاج انتباهك» — يصل إلى اللقطة جاهزًا، فلا تعيد الشاشة الأصلية حساب شيء، ولا ترى
   * أكثر مما تراه الصفحة: قواعد الظهور تُطبَّق في buildNativeSnapshot نفسها.
   */
  const extras = (): SnapshotExtras => {
    const out: SnapshotExtras = {};
    if (mine && policy) {
      const resolution = store.participantEffectiveScope(mine.id);
      let standing: NonNullable<SnapshotExtras['participant']>['standing'];
      if (myResult) {
        const awards = normalizeAwardPolicy(policy.results.awards);
        const peers = results.filter(r => r.competitionId === competition.id && r.categoryId === myResult.categoryId);
        const s = resolveAwards({
          policy: awards, tieBreakRules: competition.ruleSet?.tieBreakRules,
          candidates: peers.map(r => ({ participantId: r.participantId, participantCode: r.participantCode, finalScore: r.finalScore, maxScore: 100, criterionScores: r.criterionScores, penaltyCount: r.penaltyCount })),
        }).standings.get(mine.id);
        if (s) standing = {
          percentage: s.percentage, text: describeStanding(s, ar),
          threshold: s.kind === 'place' || s.kind === 'contested' ? s.place.minimumPercentage : s.kind === 'competing' ? awards.competingThresholdPercentage : null,
        };
      }
      const m = resolution && !resolution.blocked ? scopeMetrics(resolution.scope) : null;
      out.participant = {
        scope: resolution ? { text: resolution.blocked ? (ar ? 'لم يُحدَّد بعد' : 'Not set yet') : describeScope(resolution.scope, ar), juz: m?.juzEquivalent ?? 0, ayat: m?.ayahCount ?? 0, blocked: !!resolution.blocked } : undefined,
        standing, selfCheckIn: !!policy.operations.selfCheckIn, appeals: !!policy.appeals.enabled,
        passport: store.participantPassport || [],
      };
    }
    if (admin && policy) {
      const parts = participants.filter(p => p.competitionId === competition.id);
      const panels = committees.filter(c => c.competitionId === competition.id);
      const canPublish = ['draft', 'configured'].includes(competition.status);
      const categoriesReady = competition.categories.length > 0 && competition.categories.every(c => scopeAyahCount(categoryScopeOf(c)) > 0);
      // «ابدأ من هنا» كما في CompetitionOverview: الخطوات الست نفسها بشروطها نفسها.
      const setup = [
        { id: 'identity', title: ar ? 'الهوية' : 'Identity', note: ar ? 'الاسم والتاريخ والمكان' : 'Name, date, place', done: !!competition.startDate && !!(competition.venueName || '').trim() },
        { id: 'categories', title: ar ? 'الفئات' : 'Categories', note: competition.categories.length && !categoriesReady ? (ar ? 'حدّد نطاق الحفظ' : 'Set the scope') : (ar ? 'فئة ونطاق حفظ' : 'Category and scope'), done: categoriesReady },
        { id: 'criteria', title: ar ? 'المعايير' : 'Criteria', note: ar ? 'درجات التحكيم' : 'Scoring criteria', done: competition.ruleSet.criteria.length > 0 },
        { id: 'panels', title: ar ? 'اللجان' : 'Panels', note: ar ? 'محكّمون وفئات' : 'Judges and categories', done: panels.some(c => c.judgeIds.length > 0 && c.assignedCategories.length > 0) },
        { id: 'open', title: ar ? 'فتح التسجيل' : 'Open registration', note: ar ? 'ينشر الصفحة والرابط' : 'Publishes page and link', done: !canPublish },
        { id: 'people', title: ar ? 'المتسابقون' : 'Participants', note: ar ? 'شارك رابط التسجيل' : 'Share the link', done: parts.length > 0 },
      ];
      const tone = (x: string): 'critical' | 'warning' | 'info' => x === 'high' || x === 'critical' ? 'critical' : x === 'medium' || x === 'moderate' ? 'warning' : 'info';
      out.overview = {
        setup,
        readiness: store.getCompetitionReadiness().map((i: any) => ({ id: String(i.id), title: ar ? i.ar : i.en })),
        reviews: (store.reviewCases || []).filter(r => r.competitionId === competition.id && r.status === 'pending').slice(0, 6).map(r => {
          const p = participants.find(x => x.id === r.participantId);
          const name = p ? (ar ? p.fullNameArabic || p.fullName : p.fullName || p.fullNameArabic) : (ar ? 'متسابق' : 'A participant');
          return { id: r.id, title: ar ? `${name} — ${reviewReasonLabel(r.reason, ar)}، يحتاج قرارك` : `${name} — ${reviewReasonLabel(r.reason, ar)}, needs your decision`, tone: tone(r.severity) };
        }),
        incidents: (store.incidents || []).filter(i => i.competitionId === competition.id && i.status !== 'resolved').slice(0, 4).map(i => ({ id: i.id, title: incidentTitle(i, ar), tone: tone(i.severity), count: i.occurrences || 1 })),
        sealApprovals: new Set((store.sealApprovals || []).map(a => a.actorId)).size,
        dualSeal: !!policy.results.requireDualApprovalToSeal,
        origin: typeof window !== 'undefined' ? window.location.origin : '',
      };
    }
    return out;
  };

  useEffect(() => {
    if (!native) return;
    if (!currentUser.id || currentUser.id === 'unauthenticated') { clearNativeData(); return; }
    const t = window.setTimeout(() => {
      const visibility = policy?.results.visibility;
      const resultVisible = visibility === 'immediate' || visibility === 'private_only' || myResult?.status === 'published' || myResult?.status === 'sealed';
      setNativeDataPart('snapshot', buildNativeSnapshot({
        ar, user: currentUser, competition, competitions: competitions || [competition], participants, committees, judges, results,
        certificates: certificates || [], resultVisible, queueEstimate: queue, stage: stageOfStatus(mine?.status || 'draft'),
        extras: extras(),
      }));
    }, 400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native, ar, currentUser, competition, competitions, participants, committees, judges, results, certificates, policy, mine?.status, myResult?.status, queue?.ahead, store.reviewCases, store.incidents, store.sealApprovals, store.participantPassport]);

  // «اجعلها الحالية» من الشاشة الأصلية: الدالة نفسها التي يناديها البحث السريع في الصفحة، ولمسابقةٍ من مسابقات الحساب فقط.
  useEffect(() => {
    if (!native || !admin) return;
    return registerNativeDataActions({
      selectCompetition: (id: string) => { if ((store.competitions || []).some(c => c.id === id)) store.selectCompetition(id); },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native, admin]);

  // Lock Screen card: the app hands its ActivityKit token here and the page registers it with the person's own session.
  const followerSignedIn = native && !IS_DEMO_SESSION && ['participant', 'judge', 'head_judge', 'comp_admin'].includes(currentUser.role) && !!currentUser.id && currentUser.id !== 'unauthenticated';
  useEffect(() => {
    if (!followerSignedIn) return;
    return installNativeLiveActivityBridge(async (path, body) => {
      const user = auth.currentUser;
      if (!user) throw new Error('IDENTITY_REQUIRED');
      const token = await user.getIdToken();
      const r = await fetch(path, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP_${r.status}`);
      return r.json().catch(() => ({}));
    });
  }, [followerSignedIn, currentUser.id]);

  // Home Screen widgets: the app makes a read-only key and the page, which holds the session, enrolls it.
  useEffect(() => {
    if (!followerSignedIn) return;
    return installNativeWidgetBridge(currentUser.id, async (body) => {
      const user = auth.currentUser;
      if (!user) throw new Error('IDENTITY_REQUIRED');
      const token = await user.getIdToken();
      const r = await fetch('/api/widget/enroll', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP_${r.status}`);
    });
  }, [followerSignedIn, currentUser.id]);

  // Android Home Screen widgets (participant only, as the server answers): wiped on sign-out and account switch.
  useEffect(() => (IS_DEMO_SESSION || !androidGlancePlugin() ? undefined : watchGlanceAccount((next) => onAuthStateChanged(auth, next))), []);
  const glanceReady = !IS_DEMO_SESSION && currentUser.role === 'participant' && !!mine?.id && !!competition?.id;
  useEffect(() => {
    if (!glanceReady || !androidGlancePlugin()) return;
    const give = () => {
      if (document.visibilityState === 'visible') void enrollGlance(auth, currentUser.id, { competitionId: competition.id, participantId: mine!.id, language: ar ? 'ar' : 'en' });
    };
    give();
    // A widget placed while the app was in the background gets its key on the way back.
    document.addEventListener('visibilitychange', give);
    return () => document.removeEventListener('visibilitychange', give);
  }, [glanceReady, currentUser.id, competition?.id, mine?.id, ar]);

  // Android asks for notification permission only after the server has explicitly enabled FCM.
  // The bearer token is the signed-in user's Firebase session; token values never enter logs.
  const androidLiveEligible = !!androidLiveFcmPlugin() && !IS_DEMO_SESSION
    && ['participant', 'judge', 'head_judge', 'comp_admin'].includes(currentUser.role)
    && !!currentUser.id && currentUser.id !== 'unauthenticated' && !!competition?.id
    && ((currentUser.role === 'comp_admin' && competition.status === 'live') || ['judge', 'head_judge'].includes(currentUser.role) || (!!mine && ['in_queue', 'in_session'].includes(mine.status)));
  useEffect(() => {
    if (!androidLiveEligible) return;
    let cancelled = false;
    const register = async () => {
      const user = auth.currentUser;
      if (!user || user.uid !== currentUser.id) return;
      const idToken = await user.getIdToken();
      const headers = { authorization: `Bearer ${idToken}` };
      const status = await fetch('/api/live-activity/android/status', { headers, cache: 'no-store' });
      if (!status.ok || !(await status.json().catch(() => ({}))).enabled || cancelled) return;
      const native = await androidLiveFcmPlugin()?.getToken();
      if (!native || !native.canPost || !native.token || !native.deviceId || cancelled) return;
      const body = {
        token: native.token, deviceId: native.deviceId, competitionId: competition.id,
        ...(currentUser.role === 'participant' && mine ? { participantId: mine.id } : {}),
        language: ar ? 'ar' : 'en', v: currentUser.role === 'comp_admin' ? '3' : '2',
      };
      await fetch('/api/live-activity/android/register', {
        method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify(body), cache: 'no-store',
      });
    };
    void register().catch(() => undefined);
    return () => { cancelled = true; };
  }, [androidLiveEligible, ar, competition?.id, currentUser.id, currentUser.role, mine?.id, mine?.status]);

  useEffect(() => () => { if (native) clearNativeData(); }, [native]);
  return null;
}
