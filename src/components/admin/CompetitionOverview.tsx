import { displayTime } from '../../lib/display-format';
import { publishNativeNav } from '../../native/nativeNav';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DnaRing, DnaStepper } from '../dna/DnaKit';
import { useTabAnchor } from '../../lib/use-tab-anchor';
import { BLIND_LEVELS, resolveBlindness } from '../../lib/blind-chamber';
import {
  Activity, Award, BadgeCheck, Ellipsis, CalendarDays, ChevronLeft, ChevronRight, CircleAlert, Clock3, FileCheck2,
  Fingerprint, Gavel, LayoutDashboard, ListChecks, LockKeyhole, Network, Plus, QrCode, RadioTower, FileUp,
  ArrowRight, Search, Settings2, ShieldCheck, Sparkles, Trash2, UsersRound, MonitorX, MonitorDot, MapPin, Copy, XCircle, Globe2, Pencil, Share2,
  AlertTriangle, WifiOff, ChevronDown, Check, BookMarked, ShieldAlert, UserCog, Hourglass, UserCheck, Rocket, Info,
} from 'lucide-react';
import { useAppStore } from '../../lib/store';
import { searchMatches } from '../../lib/input-normalize';
import { JOURNEY_ORDER, deriveJourneyStage, normalizeJourneyStage } from '../../lib/journey-progress';
import { PanelConstellation } from './PanelConstellation';
import { HallFromAbove } from './HallFromAbove';
import { HALL_NEXT_DEPTH, buildDisplayBoard } from '../../lib/display-board';
import { SurfaceBoundary } from '../design-system/SurfaceBoundary';
import { FIXED_END_PHRASE, getCompetitionPolicy, isValidTimeZone } from '../../lib/competition-config';
import { Category, Competition, CompetitionPolicy, IncidentRecord, RegistrationFieldDefinition } from '../../types';
import { RegistrationFormBuilder } from './RegistrationFormBuilder';
import { ConflictOfInterestPanel, SmartSchedulePanel, QualificationPanel, RegistrationPaymentsPanel } from './GovernancePanels';
import { DiscoverPublishPanel } from './CommercialPanels';
import { Hint, SetupPath, StatStrip, ToolTile, type SetupStep } from './OrganizerKit';
import { IdentityGovernance } from './IdentityGovernance';
import { can } from '../../lib/permissions';
import { describeScope, scopeAyahCount, scopeMetrics } from '../../lib/quran-scope';
import { categoryScopeOf } from '../../lib/scope-engine';
import { Button } from '../design-system/Button';
import { DateInput } from '../design-system/DateInput';
import { TIMEZONES, timezoneLabel } from '../../lib/timezones';
import { incidentTitle } from '../../lib/incident-language';
import { AdvisoryNote } from '../design-system/AdvisoryNote';
import { Ratio } from '../design-system/Ratio';
import { Badge } from '../design-system/Badge';
import { EnterpriseWorkspace } from './EnterpriseWorkspace';
import { QuestionEngineWorkspace } from './QuestionEngineWorkspace';
import { FairDrawParityNote } from './FairDrawParityNote';
import {bilingualName,  uiToken, localizedCountry, sealFailureLabel, reviewReasonLabel, serverErrorLabel } from '../../lib/ui-language';
import { ContinuityRecovery } from '../operations/ContinuityRecovery';
import { RealQRCode } from '../design-system/RealQRCode';
import { DEFAULT_AWARD_POLICY, normalizeAwardPolicy, validateAwardPolicy, type AwardPlace } from '../../lib/award-places';
import { DEFAULT_READING_VALUE, readingOptions, readingUnavailableReason } from '../../lib/quran-reading-sources';
import { DELIVERED_RAWI_IDS } from '../judge/OfficialMushafSurface';
import { useConfirm } from '../design-system/ConfirmDialog';
import { Modal } from '../design-system/Modal';
import { deleteCompetitionLogo, isManagedBrandLogoUrl, uploadCompetitionLogo } from '../../lib/brand-assets';
import { auth } from '../../lib/firebase';
import { categoryResultsCsv, participantResultsCsv, resultsFileName } from '../../lib/results-report';
import { AttentionBoard, type AttentionItem, type AttentionTone } from './AttentionBoard';
import { TieDecisionPanel } from './TieDecisionPanel';

const isAr=(language:string)=>language==='ar';
type MainView='overview'|'design'|'engine'|'participants'|'operations'|'judging'|'results'|'enterprise';
type PolicySection='identity'|'registration'|'judging'|'appeals'|'results'|'certificate'|'conflicts'|'schedule'|'qualification'|'discover';

type Store=ReturnType<typeof useAppStore>;
type Focus={tab?:string;n:number};
const validTab=<T extends string>(tab:string|undefined,all:readonly T[],fallback:T):T=>all.includes(tab as T)?tab as T:fallback;

export const CompetitionOverview: React.FC = () => {
 const store=useAppStore(); const {competition,participants,committees,reviewCases,language}=store; const ar=isAr(language);
 const policy=getCompetitionPolicy(competition); const readiness=store.getCompetitionReadiness();
 const scopedParticipants=participants.filter(p=>p.competitionId===competition.id);
 const scopedCommittees=committees.filter(c=>c.competitionId===competition.id);
 const [view,setView]=useState<MainView>('overview'); const [section,setSection]=useState<PolicySection>('identity'); const [focus,setFocus]=useState<Focus>({n:0});
 /* خطوةٌ في «ابدأ من هنا» تنقل إلى شاشتها وإلى تبويبها الداخلي مباشرة، لا إلى أول الإعدادات. */
 const goTo=(v:MainView,sec?:PolicySection,tab?:string)=>{if(sec)setSection(sec);setFocus(f=>({tab,n:f.n+1}));setView(v)}; const [query,setQuery]=useState(''); const [simCount,setSimCount]=useState(Math.max(1,scopedCommittees.length));
 useEffect(()=>{const open=()=>setView('design');const engine=()=>setView('engine');window.addEventListener('mizan:open-competition-dna',open as EventListener);window.addEventListener('mizan:open-scope-engine',engine as EventListener);return()=>{window.removeEventListener('mizan:open-competition-dna',open as EventListener);window.removeEventListener('mizan:open-scope-engine',engine as EventListener)}},[]);
 useEffect(()=>{setSimCount(Math.max(1,scopedCommittees.length))},[competition.id]);
 const sim=useMemo(()=>store.runSimulation(simCount,30),[simCount,scopedParticipants.length,scopedCommittees.length,competition.id,competition.ruleSet.questionDurationMinutes]);
 const filtered=scopedParticipants.filter(p=>searchMatches(`${p.code} ${p.fullName} ${p.fullNameArabic} ${localizedCountry(p.country,ar)}`,query));
 /*
  * بنود «ما يحتاج تدخّلك» تحمل ما يقرّر ترتيبها، لا عناوينها فقط.
  *
  * كانت `{id,title,kind}` وحدها، فتُعرض خمسةَ أسطرٍ متساوية الوزن مهما اختلفت خطورتُها
  * وتكرارُها وعمرُها — والبيانات تحمل الثلاثة أصلًا: `severity` في حالة المراجعة وفي
  * العطل، و`occurrences` و`lastOccurredAt` في العطل. فتُمرَّر كما هي إلى اللوحة، ولا
  * يُخترع منها شيء: بندٌ بلا وقتٍ معروف لا يُعرض له وقت.
  *
  * والحدّ رُفع من ثلاثٍ وحالتين إلى ستٍّ وأربع: اللوحة ترتّب بالخطورة لا بالورود، فالقصّ
  * المبكّر كان يحذف حرجًا وقع متأخّرًا ويُبقي هيّنًا وقع أوّلًا.
  */
 const reviewTone=(x:'high'|'medium'|'low'):AttentionTone=>x==='high'?'critical':x==='medium'?'warning':'info';
 const incidentTone=(x:IncidentRecord['severity']):AttentionTone=>x==='critical'?'critical':x==='moderate'?'warning':'info';
 const attention:AttentionItem[]=[
  ...readiness.map(i=>({id:i.id,title:ar?i.ar:i.en,kind:'setup' as const,tone:'info' as const})),
  ...reviewCases.filter(r=>r.competitionId===competition.id&&r.status==='pending').slice(0,6).map(r=>({
   id:r.id,
   title:(()=>{const p=store.participants.find(x=>x.id===r.participantId);const name=p?(ar?p.fullNameArabic||p.fullName:p.fullName||p.fullNameArabic):(ar?'متسابق':'A participant');return ar?`${name} — ${reviewReasonLabel(r.reason,ar)}، يحتاج قرارك`:`${name} — ${reviewReasonLabel(r.reason,ar)}, needs your decision`})(),
   kind:'review' as const,
   tone:reviewTone(r.severity),
  })),
  ...store.incidents.filter(i=>i.competitionId===competition.id&&i.status!=='resolved').slice(0,4).map(i=>({
   id:i.id,
   title:incidentTitle(i,ar),
   kind:'incident' as const,
   tone:incidentTone(i.severity),
   count:i.occurrences||1,
   at:i.lastOccurredAt||i.reportedAt,
  })),
 ];
 const patchPolicy=(mutate:(p:CompetitionPolicy)=>void)=>store.updateCompetitionPolicy(p=>{mutate(p);return p});
 const orgManager=store.currentUser.role==='org_admin'; const leaveCompetition=()=>{window.location.hash='';};
 useEffect(()=>{let alive=true;const sync=async()=>{const user=auth.currentUser;if(!user)return;if(!['super_admin','operator_owner','operator_admin','org_admin','comp_admin','auditor'].includes(store.currentUser.role))return;try{const token=await user.getIdToken();const params=new URLSearchParams({competitionId:competition.id});if(store.currentUser.role==='super_admin')params.set('organizationId',competition.organizationId);const response=await fetch(`/api/identity/governance?${params}`,{headers:{authorization:`Bearer ${token}`},cache:'no-store'});const body=await response.json();if(alive&&response.ok)store.syncAuthorizedJudgeProfiles(body.accounts||[],body.grants||[])}catch{/* Keep the last server-governed profiles during a transient outage. */}};void sync();return()=>{alive=false}},[competition.id,competition.organizationId,store.currentUser.role]);
 const [moreOpen,setMoreOpen]=useState(false);
 useEffect(()=>{if(!moreOpen)return;const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setMoreOpen(false)};window.addEventListener('keydown',esc);return()=>window.removeEventListener('keydown',esc)},[moreOpen]);
 useEffect(()=>{setMoreOpen(false)},[view]);
 const nav=[{id:'overview' as const,icon:LayoutDashboard,ar:'نظرة عامة',short:'نظرة',en:'Overview'},{id:'design' as const,icon:Settings2,ar:'هوية المسابقة',short:'الهوية',en:'Competition DNA'},{id:'engine' as const,icon:BookMarked,ar:'النطاق والأسئلة',short:'الأسئلة',en:'Scope & questions'},{id:'participants' as const,icon:UsersRound,ar:'المشاركون',en:'Participants'},{id:'operations' as const,icon:RadioTower,ar:'التشغيل',en:'Operations'},{id:'judging' as const,icon:Gavel,ar:'التحكيم',en:'Judging'},{id:'results' as const,icon:Award,ar:'النتائج',en:'Results'},{id:'enterprise' as const,icon:ShieldCheck,ar:'متقدّم',short:'متقدّم',en:'Advanced'}];
 /* شريط الهاتف السفلي لا يتّسع لثمانية: خمسة تبقى والبقية تحت «المزيد» (الأعرض والدوو يعرضانها كلها). */
 const overflow=new Set<MainView>(['operations','results','enterprise']);
 // تطبيق Apple (NativeShell.swift): أقسام المسابقة نفسها شريطَ تبويبات أصليًّا، واختيارها ينادي setView نفسها.
 useEffect(()=>{const sym:Record<string,string>={overview:'square.grid.2x2',design:'slider.horizontal.3',engine:'book.closed',participants:'person.3',operations:'dot.radiowaves.left.and.right',judging:'hammer',results:'rosette',enterprise:'checkmark.shield'};const tabs=new Set(['overview','engine','participants','judging']);publishNativeNav({items:nav.map(n=>({id:n.id,label:ar?n.short??n.ar:n.en,symbol:sym[n.id]??'circle',tab:tabs.has(n.id),group:tabs.has(n.id)?undefined:(ar?'المسابقة':'Competition')})),active:view},{open:(id)=>{if(nav.some(n=>n.id===id))setView(id as typeof view)}});return()=>publishNativeNav(null)},[view,ar]);
 return <div className="mz-spread-host max-w-[1500px] mx-auto px-4 sm:px-6 py-5 sm:py-7"><div className="flex gap-6">
  <aside className="mz-el-aside hidden lg:block w-52 shrink-0 pt-1"><div className="sticky top-24 space-y-1"><div className="px-3 mb-4"><div className="text-xs font-black tracking-[.16em] text-[#666a67]">{competition.edition}</div><div className="mt-1 text-sm font-extrabold text-[#303733] line-clamp-2">{bilingualName(competition,ar)}</div></div>{nav.map(n=><NavButton key={n.id} active={view===n.id} onClick={()=>setView(n.id)} icon={n.icon} label={ar?n.ar:n.en}/>)}</div></aside>
  <div className="mz-spread mz-spread-index min-w-0 flex-1" data-mz-view={view}>
   {orgManager&&<div className="mb-4"><Button size="sm" variant="ghost" onClick={leaveCompetition} icon={<ArrowRight className="w-4 h-4 ltr:rotate-180"/>}>{ar?'العودة إلى مسابقات الجهة':'Back to organization competitions'}</Button></div>}
   <nav aria-label={ar?'أقسام المسابقة':'Competition sections'} className="mz-el-mnav lg:hidden mb-4"><div className="grid grid-cols-4 gap-1.5">{nav.map(n=><button key={n.id} type="button" aria-current={view===n.id?'page':undefined} onClick={()=>setView(n.id)} className={`${overflow.has(n.id)?'mz-mnav-over ':''}flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 transition ${view===n.id?'border-[color:var(--emerald)] bg-[var(--emerald)] text-white shadow-sm':'border-[#e2e0d8] bg-white text-[color:var(--emerald)]'}`}><n.icon className="h-5 w-5"/><span className="w-full truncate text-center text-[12px] font-black leading-tight">{ar?n.short??n.ar:n.en}</span></button>)}<button type="button" aria-expanded={moreOpen} aria-controls="mz-mnav-sheet" aria-current={overflow.has(view)?'page':undefined} onClick={()=>setMoreOpen(o=>!o)} className={`mz-mnav-more min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 ${overflow.has(view)?'border-[color:var(--emerald)] bg-[var(--emerald)] text-white shadow-sm':'border-[#e2e0d8] bg-white text-[color:var(--emerald)]'}`}><Ellipsis className="h-5 w-5"/><span className="w-full truncate text-center text-[12px] font-black leading-tight">{ar?'المزيد':'More'}</span></button></div></nav>
   {moreOpen&&<div className="mz-mnav-sheet no-print"><button type="button" tabIndex={-1} aria-label={ar?'إغلاق':'Close'} className="mz-mnav-scrim" onClick={()=>setMoreOpen(false)}/><div id="mz-mnav-sheet" role="group" aria-label={ar?'أقسام أخرى':'More sections'} className="mz-mnav-panel">{nav.filter(n=>overflow.has(n.id)).map(n=><button key={n.id} type="button" aria-current={view===n.id?'page':undefined} onClick={()=>{setView(n.id);setMoreOpen(false);window.scrollTo({top:0})}}><n.icon className="h-5 w-5 shrink-0"/><span>{ar?n.ar:n.en}</span></button>)}</div></div>}
   <SurfaceBoundary ar={ar} label={ar?'هذا القسم':'This section'}>
   {view==='overview'&&<Overview store={store} ar={ar} attention={attention} readiness={readiness} onConfigure={()=>setView('design')} goTo={goTo}/>} 
   {view==='design'&&<CompetitionDNA store={store} ar={ar} policy={policy} section={section} setSection={setSection} patchPolicy={patchPolicy} focus={focus}/>} 
   {view==='engine'&&<ScopeAndQuestions store={store} ar={ar} policy={policy} patchPolicy={patchPolicy}/>} 
   {view==='participants'&&<ParticipantsView store={store} ar={ar} query={query} setQuery={setQuery} filtered={filtered}/>} 
   {view==='operations'&&<OperationsView mode="operations" store={store} ar={ar} sim={sim} simCount={simCount} setSimCount={setSimCount} attention={attention}/>}
   {view==='judging'&&<><div className="mb-5 flex items-center gap-3"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[var(--emerald)] text-white"><Gavel className="h-8 w-8"/></span><h1 className="text-2xl font-black">{ar?'اللجان والمحكمون':'Panels & judges'}</h1></div><OperationsView mode="judging" store={store} ar={ar} sim={sim} simCount={simCount} setSimCount={setSimCount} attention={attention} focus={focus}/></>}
   {view==='results'&&<ResultsView store={store} ar={ar}/>} 
   {view==='enterprise'&&<EnterpriseWorkspace/>} 
   </SurfaceBoundary>
  </div>
 </div></div>;
};

/*
 * «اليوم» — شاشة يفهمها من يراها أول مرة.
 *
 * كانت تعرض الحالة بكلمتها البرمجية (registration_open)، وشرطتين مكان التاريخ والمكان،
 * ومسارًا من ثلاث عشرة مرحلة يُقصّ عند الثامنة، وسطرًا يشرح الألوان. صارت: حالةٌ بالعربية
 * ونقطة لون، وخطوةٌ تالية واحدة واضحة، وبطاقاتٌ كبيرة بأيقونات، ورحلةٌ من ست محطات تُرى
 * كلها ويُعلَّم فيها «أنت هنا».
 */
const STATUS_HUMAN:Record<string,{ar:string;en:string;tone:'green'|'amber'|'grey'|'blue'}>={
 draft:{ar:'قيد الإعداد',en:'Being set up',tone:'grey'},
 configured:{ar:'جاهزة للفتح',en:'Ready to open',tone:'amber'},
 registration_open:{ar:'التسجيل مفتوح',en:'Registration open',tone:'green'},
 registration_closed:{ar:'التسجيل مغلق',en:'Registration closed',tone:'amber'},
 live:{ar:'المسابقة جارية الآن',en:'Running now',tone:'green'},
 paused:{ar:'متوقفة مؤقتًا',en:'Paused',tone:'amber'},
 judging_complete:{ar:'انتهى التحكيم',en:'Judging finished',tone:'blue'},
 results_sealed:{ar:'النتائج معتمدة',en:'Results approved',tone:'blue'},
 results_published:{ar:'النتائج معلنة',en:'Results announced',tone:'green'},
 completed:{ar:'انتهت المسابقة',en:'Finished',tone:'grey'},
 archived:{ar:'مؤرشفة',en:'Archived',tone:'grey'},
};
const TONE_DOT={green:'bg-[#2E7D5B]',amber:'bg-[#C08A2E]',grey:'bg-[#9AA19C]',blue:'bg-[#3F6E8C]'} as const;
const TONE_PILL={green:'bg-[var(--emerald-soft)] text-[color:var(--emerald)]',amber:'bg-[#F5EDE2] text-[#7a5a2f]',grey:'bg-[#EFEDE7] text-[#4f5752]',blue:'bg-[#E6EEF3] text-[#2C4F66]'} as const;
export const competitionStatusHuman=(status:string,ar:boolean)=>{const s=STATUS_HUMAN[status]||STATUS_HUMAN.draft;return {label:ar?s.ar:s.en,tone:s.tone}};
const StatusPill=({c,ar}:{c:Competition;ar:boolean})=>{const s=competitionStatusHuman(c.status,ar);return <span className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-black ${TONE_PILL[s.tone]}`}><span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full ${TONE_DOT[s.tone]}`}/>{s.label}</span>};
/* ست محطات بدل ثلاث عشرة مرحلة تقنية: ما يفهمه المنظّم من رحلة مسابقته. */
const JOURNEY:{ar:string;en:string;icon:React.ComponentType<{className?:string}>}[]=[
 {ar:'الإعداد',en:'Set up',icon:Settings2},
 {ar:'التسجيل',en:'Registration',icon:FileCheck2},
 {ar:'الحضور',en:'Arrival',icon:MapPin},
 {ar:'التحكيم',en:'Judging',icon:Gavel},
 {ar:'النتائج',en:'Results',icon:Award},
 {ar:'الشهادات',en:'Certificates',icon:BadgeCheck},
];
/* على الهاتف مطويّ وعلى الشاشات الأعرض مفتوح؛ يتبع تغيّر العرض (تدوير/تحجيم) دون المساس بطيّ المستخدم بين التغييرين. */
const NumbersDetails=({summary,children}:{summary:React.ReactNode;children:React.ReactNode})=>{
 const ref=useRef<HTMLDetailsElement>(null);
 const wide=()=>typeof window==='undefined'||!window.matchMedia||!window.matchMedia('(max-width:639px)').matches;
 useEffect(()=>{if(typeof window==='undefined'||!window.matchMedia)return;const mq=window.matchMedia('(max-width:639px)');const on=()=>{if(ref.current)ref.current.open=!mq.matches};mq.addEventListener('change',on);return()=>mq.removeEventListener('change',on)},[]);
 return <details ref={ref} className="group mizan-numbers" open={wide()}>{summary}{children}</details>;
};
export const journeyStepOf=(status:string)=>({draft:0,configured:0,registration_open:1,registration_closed:2,live:3,paused:3,judging_complete:4,results_sealed:4,results_published:5,completed:6,archived:6} as Record<string,number>)[status]??0;
const formatDay=(iso:string,ar:boolean)=>{if(!iso)return '';const d=new Date(`${iso}T00:00:00`);return Number.isNaN(d.getTime())?iso:d.toLocaleDateString(ar?'ar-KW-u-nu-latn':'en-GB',{day:'numeric',month:'long',year:'numeric'})};

const Overview=({store,ar,attention,readiness,onConfigure,goTo}:{store:Store;ar:boolean;attention:AttentionItem[];readiness:any[];onConfigure:()=>void;goTo:(v:MainView,sec?:PolicySection,tab?:string)=>void})=>{
 const {competition,sealApprovals}=store;
 const participants=store.participants.filter(p=>p.competitionId===competition.id);
 const committees=store.committees.filter(c=>c.competitionId===competition.id);
 const canPublish=['draft','configured'].includes(competition.status); const publicPageReady=!canPublish; const [publishIssues,setPublishIssues]=useState<string[]>([]); const [publishSuccess,setPublishSuccess]=useState(false); const [publishing,setPublishing]=useState(false);
 const publish=async()=>{setPublishSuccess(false);setPublishing(true);try{const out=await store.publishCompetition();if(out.ok){setPublishIssues([]);setPublishSuccess(true);window.setTimeout(()=>{window.location.hash=`competition?comp=${competition.id}`},80)}else setPublishIssues(out.issues||[ar?'تعذر فتح المسابقة.':'Could not open competition.'])}catch{setPublishIssues([ar?'تعذر فتح المسابقة. أعد المحاولة بعد التحقق من الاتصال.':'Could not open competition. Check the connection and try again.'])}finally{setPublishing(false)}};
 const step=journeyStepOf(competition.status);
 const when=[formatDay(competition.startDate,ar),competition.endDate&&competition.endDate!==competition.startDate?formatDay(competition.endDate,ar):''].filter(Boolean).join(ar?' — ':' – ');
 const policy=getCompetitionPolicy(competition);
 const sealCount=new Set(sealApprovals.map(a=>a.actorId)).size;
 /*
  * «ابدأ من هنا».
  *
  * من يدخل مسابقته أول مرة لا يعرف أين يبدأ ولا ما بعده. ست خطوات بأيقونات، المنجز منها يُحسب
  * من بيانات المسابقة نفسها (تاريخٌ ومكان، فئةٌ ذات نطاق، معايير، لجنةٌ فيها محكّم وفئة، فتحٌ،
  * متسابقون)، والتالي مضيء بزرّه، وكل خطوة تنقل إلى شاشتها وتبويبها مباشرة.
  */
 const scopedPanels=committees;
 const categoriesReady=competition.categories.length>0&&competition.categories.every(c=>scopeAyahCount(categoryScopeOf(c))>0);
 const setupSteps:SetupStep[]=[
  {id:'identity',icon:Fingerprint,title:ar?'الهوية':'Identity',note:ar?'الاسم والتاريخ والمكان':'Name, date, place',done:!!competition.startDate&&!!(competition.venueName||'').trim(),onGo:()=>goTo('design','identity','info')},
  {id:'categories',icon:BookMarked,title:ar?'الفئات':'Categories',note:competition.categories.length&&!categoriesReady?(ar?'حدّد نطاق الحفظ':'Set the scope'):(ar?'فئة ونطاق حفظ':'Category and scope'),done:categoriesReady,onGo:()=>competition.categories.length?goTo('engine'):goTo('design','identity','categories')},
  {id:'criteria',icon:ListChecks,title:ar?'المعايير':'Criteria',note:ar?'درجات التحكيم':'Scoring criteria',done:competition.ruleSet.criteria.length>0,onGo:()=>goTo('design','judging','rubric')},
  {id:'panels',icon:Gavel,title:ar?'اللجان':'Panels',note:ar?'محكّمون وفئات':'Judges and categories',done:scopedPanels.some(c=>c.judgeIds.length>0&&c.assignedCategories.length>0),onGo:()=>goTo('judging')},
  {id:'open',icon:Rocket,title:ar?'فتح التسجيل':'Open registration',note:ar?'ينشر الصفحة والرابط':'Publishes page and link',done:!canPublish,cta:ar?'افتح الآن':'Open now',busy:publishing,onGo:()=>{if(canPublish&&!publishing)void publish()}},
  {id:'people',icon:UsersRound,title:ar?'المتسابقون':'Participants',note:ar?'شارك رابط التسجيل':'Share the link',done:participants.length>0,onGo:()=>goTo('design','identity','share')},
 ];
 /* ورقتان داخل الملخّص نفسه (iPhone Duo المفتوح عرضًا، src/duo-pattern.css §11): خارجه كتلتان متتاليتان بالتباعد نفسه. */
 return <div className="mz-ov space-y-5"><div className="mz-ov-a min-w-0 space-y-5">
  <section className="mizan-surface p-6 sm:p-8"><div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6"><div className="min-w-0"><StatusPill c={competition} ar={ar}/><h1 className="mizan-title text-3xl sm:text-4xl font-black mt-4 leading-tight">{bilingualName(competition,ar)}</h1>
   {(when||competition.venueName)?<div className="mt-4 flex flex-wrap gap-2">{when&&<span className="inline-flex items-center gap-2 rounded-xl bg-[#f4f2ec] px-3.5 py-2 text-sm font-bold text-[#3f4742]"><CalendarDays className="w-5 h-5 text-[color:var(--emerald)]"/>{when}</span>}{competition.venueName&&<span className="inline-flex items-center gap-2 rounded-xl bg-[#f4f2ec] px-3.5 py-2 text-sm font-bold text-[#3f4742]"><MapPin className="w-5 h-5 text-[color:var(--emerald)]"/>{competition.venueName}</span>}</div>
   :<button type="button" onClick={onConfigure} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl border border-dashed border-[#cddbd3] bg-[#F7FAF8] px-4 text-sm font-bold text-[color:var(--emerald)]"><CalendarDays className="w-5 h-5"/>{ar?'أضف التاريخ والمكان':'Add date and place'}</button>}</div>
   <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">{canPublish?<Button size="lg" loading={publishing} onClick={()=>void publish()} icon={<Activity className="w-5 h-5"/>}>{ar?'فتح المسابقة':'Open competition'}</Button>:<Button size="lg" onClick={()=>{window.location.hash=`#competition?comp=${encodeURIComponent(competition.id)}`}} icon={<Globe2 className="w-5 h-5"/>}>{ar?'صفحة المسابقة':'Competition page'}</Button>}<Button size="lg" onClick={onConfigure} variant="outline" icon={<Settings2 className="w-5 h-5"/>}>{ar?'الإعدادات':'Settings'}</Button></div></div>
   {publishSuccess&&<div role="status" className="mt-5 rounded-xl bg-[var(--emerald-soft)] text-[color:var(--emerald)] p-4 text-sm font-bold">{ar?'تم فتح المسابقة ونشر واجهتها العامة بنجاح.':'Competition is open and its public page is published.'}</div>}{publishIssues.length>0&&<div role="status" className="mt-5 rounded-xl bg-[var(--amber-soft)] text-[#725630] p-4 text-sm font-bold"><div>{ar?'قبل فتح المسابقة أكمل التالي:':'Complete these before opening the competition:'}</div><ul className="mt-2 list-disc list-inside space-y-1">{publishIssues.map(x=><li key={x}>{x}</li>)}</ul></div>}</section>
  <SetupPath ar={ar} steps={setupSteps} playKey={`setup:${competition.id}`}/>
  {publicPageReady&&<section><ShareRegistration c={competition} ar={ar}/></section>}
  </div><div className="mz-ov-b min-w-0 space-y-5">
  <NumbersDetails summary={<summary className="mizan-surface flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 sm:hidden [&::-webkit-details-marker]:hidden"><span className="text-sm font-black">{ar?'أرقام المسابقة':'Competition numbers'}</span><ChevronDown className="w-4 h-4 shrink-0 transition group-open:rotate-180" aria-hidden="true"/></summary>}><div className="mt-3 sm:mt-0"><section className="grid grid-cols-1 sm:grid-cols-3 gap-3"><MetricCard icon={UsersRound} value={participants.length} label={ar?'مشارك مسجَّل':'Registered'}/><MetricCard icon={Clock3} value={participants.filter(p=>p.status==='in_queue').length} label={ar?'ينتظرون دورهم':'Waiting their turn'}/><MetricCard icon={Gavel} value={committees.filter(c=>c.status!=='offline').length} label={ar?'لجنة تعمل':'Panels working'}/></section></div></NumbersDetails>
  <section className="grid gap-4 [&>*]:min-w-0">
   <div className="mizan-surface p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><div className="mizan-kicker">{ar?'نبض المسابقة':'COMPETITION PULSE'}</div><h2 className="text-lg font-black mt-0.5">{ar?'رحلة المسابقة':'Competition journey'}</h2></div>{readiness.length>0&&canPublish&&<button type="button" onClick={onConfigure} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#F5EDE2] px-3 text-xs font-black text-[#7a5a2f]"><CircleAlert className="w-4 h-4"/>{ar?`${readiness.length} لإكمال الإعداد`:`${readiness.length} to finish setup`}</button>}</div>
    <div className="relative mt-5"><DnaStepper reveal playKey={`comp:${competition.id}`} size="lg" ariaLabel={ar?'رحلة المسابقة':'Competition journey'} stateText={ar?{current:'',pending:'لاحقًا'}:{done:'done',current:'',pending:'upcoming',returned:'returned',blocked:'blocked'}} steps={JOURNEY.map((s,i)=>({key:s.en,label:<>{ar?s.ar:s.en}{i===step&&<span className="mt-0.5 block text-[13px] font-medium text-[var(--emerald-2)]">{ar?'أنت هنا':'You are here'}</span>}</>,state:i<step?'done' as const:i===step?'current' as const:'pending' as const,icon:i<step?undefined:<s.icon className="w-5 h-5"/>}))}/>
    <ul className="mt-5 grid grid-cols-3 sm:hidden items-stretch justify-center gap-2" aria-label={ar?'أرقام الرحلة':'Journey counts'}>{([[participants.length,ar?'مشارك مسجَّل':'Registered'],[participants.filter(p=>p.status==='in_queue').length,ar?'ينتظرون دورهم':'Waiting their turn'],[committees.filter(c=>c.status!=='offline').length,ar?'لجنة تعمل':'Panels working']] as const).map(([n,l],i)=><li key={i} className="flex flex-col items-center justify-center gap-1 text-center sm:flex-row sm:items-baseline sm:gap-2 rounded-xl bg-[var(--surface-soft)] px-2 sm:px-3 py-2"><span className="text-xl font-black leading-none tabular-nums text-[var(--ink)]">{n}</span><span className="text-[11px] font-bold leading-4 text-[var(--muted)]">{l}</span></li>)}</ul></div>
    {policy.results.requireDualApprovalToSeal&&sealCount>0&&<div className="mt-5 rounded-xl bg-[var(--amber-soft)] px-4 py-3 text-sm font-bold text-[var(--amber)]">{ar?`اعتماد النتائج: ${sealCount} من 2`:`Result approvals: ${sealCount} of 2`}</div>}</div>
   {/* كان عددًا فوق خمسة أسطرٍ متساوية الوزن؛ صار لوحةً ترتّب بالخطورة وتقول التركيب. */}
   <AttentionBoard items={attention} ar={ar} max={6} title={ar?'ما يحتاج انتباهك':'Needs your attention'}/>
  </section>
 </div></div>;
};

/*
 * «النطاق» و«الأسئلة» في مدخلٍ واحد.
 *
 * كانت الأسئلة تبويبًا داخل «هوية المسابقة» والنطاق مدخلًا مستقلًا في الشريط الجانبي،
 * فيبحث المنظّم عن إعدادٍ واحد في مكانين. صارا أيقونة واحدة بتبويبين داخليين.
 */
const ScopeAndQuestions=({store,ar,policy,patchPolicy}:{store:Store;ar:boolean;policy:CompetitionPolicy;patchPolicy:(fn:(p:CompetitionPolicy)=>void)=>void})=>{
 const [tab,setTab]=useState<'scope'|'questions'>('scope');
 const tabAnchor=useTabAnchor(tab);
 return <div className="space-y-4">
  <div><h1 className="flex items-center gap-2 text-2xl sm:text-3xl font-black">{ar?'النطاق والأسئلة':'Scope & questions'}<Hint ar={ar} text={ar?'من أين يُسأل المتسابق، وكيف يُختار سؤاله.':'Where participants are asked from, and how their questions are chosen.'}/></h1></div>
  <div role="tablist" ref={tabAnchor} aria-label={ar?'النطاق والأسئلة':'Scope & questions'} className="mizan-tabs">
   {([['scope',BookMarked,ar?'النطاق':'Scope'],['questions',Sparkles,ar?'الأسئلة':'Questions']] as const).map(([id,Icon,label])=><button key={id} type="button" role="tab" aria-selected={tab===id} onClick={()=>setTab(id)} className={`mizan-tab ${tab===id?'is-active':''}`}><Icon className="w-4 h-4"/>{label}</button>)}
  </div>
  {tab==='scope'&&<QuestionEngineWorkspace/>}
  {tab==='questions'&&<div className="mizan-surface p-5 sm:p-7"><QuestionsSection store={store} ar={ar} policy={policy} patch={patchPolicy}/></div>}
 </div>;
};

const CompetitionDNA=({store,ar,policy,section,setSection,patchPolicy,focus}:{store:Store;ar:boolean;policy:CompetitionPolicy;section:PolicySection;setSection:(s:PolicySection)=>void;patchPolicy:(fn:(p:CompetitionPolicy)=>void)=>void;focus:Focus})=>{
 const {competition}=store; const sections:[PolicySection,React.ComponentType<{className?:string}>,string][]=[['identity',Fingerprint,ar?'الهوية والفئات':'Identity & categories'],['registration',FileCheck2,ar?'التسجيل والشروط':'Registration'],['judging',Gavel,ar?'التحكيم':'Judging'],['appeals',ListChecks,ar?'الاعتراضات':'Appeals'],['results',LockKeyhole,ar?'النتائج':'Results'],['certificate',Award,ar?'الشهادة':'Certificates']];
 /* تضارب المصالح، والجدولة الذكية، وهرم التأهيل، ودليل الاكتشاف: مخفيّة من القائمة مؤقتًا — اللوحات نفسها باقية أدناه، تُعاد بإضافة أسمائها إلى هذه القائمة. */
 return <div className="space-y-4">
  <div className="grid lg:grid-cols-[220px_minmax(0,1fr)] gap-4 min-w-0">
   <div className="mizan-surface p-1.5 lg:p-2 h-fit min-w-0"><div className="flex gap-1 overflow-x-auto overscroll-x-contain snap-x pb-0.5 lg:grid lg:grid-cols-1 lg:overflow-visible lg:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{sections.map(([id,Icon,label])=><button key={id} onClick={e=>{setSection(id);e.currentTarget.scrollIntoView?.({inline:'center',block:'nearest'})}} aria-current={section===id?'true':undefined} className={`flex min-h-11 shrink-0 snap-start items-center gap-2 whitespace-nowrap px-3 py-2 lg:py-2.5 rounded-xl text-xs sm:text-sm font-bold text-start ${section===id?'bg-[var(--emerald-soft)] text-[color:var(--emerald)]':'text-[#626a65] hover:bg-[#f2f0ea]'}`}><Icon className="w-4 h-4 shrink-0"/><span className="min-w-0 lg:truncate">{label}</span></button>)}</div></div>
   <div className="mizan-surface p-5 sm:p-7 min-h-[520px] min-w-0 max-w-full overflow-x-clip">
    {section==='identity'&&<IdentitySection store={store} ar={ar} focus={focus}/>} 
    {section==='registration'&&<RegistrationSection ar={ar} policy={policy} patch={patchPolicy} days={{startDate:competition.startDate,endDate:competition.endDate}}/>} 
    {section==='judging'&&<JudgingSection store={store} ar={ar} policy={policy} patch={patchPolicy} focus={focus}/>} 
    {section==='appeals'&&<AppealsSection ar={ar} policy={policy} patch={patchPolicy}/>} 
    {section==='results'&&<ResultPolicySection ar={ar} policy={policy} patch={patchPolicy}/>} 
    {section==='certificate'&&<CertificateSection store={store} ar={ar} policy={policy} patch={patchPolicy}/>} 
    {section==='conflicts'&&<ConflictOfInterestPanel mode="review"/>}
    {section==='schedule'&&<SmartSchedulePanel/>}
    {section==='qualification'&&<QualificationPanel/>}
    {section==='discover'&&<DiscoverPublishPanel/>}
   </div>
  </div>
 </div>;
};

/*
 * نطاق الحفظ لم يعد رقمًا يُكتب باليد.
 *
 * «عشرة أجزاء» لا تحدد أي عشرة، فكان الرقم يصل إلى السحب بوصفه حدًّا أعلى للجزء فيُسأل
 * المتسابق مما لم يحفظ. الحقل هنا صار عرضًا للنطاق الحقيقي وبابًا إلى الشاشة التي ترسمه.
 */
/* اسم الفئة الإنجليزي: ما فيه حروف لاتينية يبقى كما هو؛ وما سواه (رقمٌ وحده أو نصٌّ عربي)
   يُشتق من نطاقها الحقيقي. */
export const englishCategoryName=(cat:Category,index:number)=>{
 if(/[A-Za-z]/.test(cat.name||''))return cat.name;
 const scope=categoryScopeOf(cat);
 if(scopeAyahCount(scope)>0){const m=scopeMetrics(scope);if(m.fullJuz.length>=30)return 'Full Quran';if(m.fullJuz.length>0)return `${m.fullJuz.length} Juz`}
 const n=Math.round(Number(String(cat.name||'').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))||0);
 if(n>=30)return 'Full Quran';if(n>0)return `${n} Juz`;
 return `Category ${index+1}`;
};
const ScopeHandoff=({ar,label,category}:{ar:boolean;label:string;category?:Category})=>{
 const scope=category?categoryScopeOf(category):null;
 const defined=!!scope&&scopeAyahCount(scope)>0;
 const metrics=defined?scopeMetrics(scope!):null;
 return <Control label={label}>
  <div className="rounded-xl border border-[#dcdad2] bg-white p-3">
   <div className="flex items-start justify-between gap-2">
    <div className="min-w-0">
     <div className="text-xs font-black text-[#24302b] truncate">{defined?describeScope(scope!,ar):(ar?'لم يُحدَّد بعد':'Not defined yet')}</div>
     <div className="text-xs text-[color:var(--muted)] mt-0.5">{metrics?(ar?`${metrics.ayahCount} آية · ${metrics.fullJuz.length} جزءًا كاملًا · ${metrics.segmentCount} مقطعًا`:`${metrics.ayahCount} ayat · ${metrics.fullJuz.length} complete juz · ${metrics.segmentCount} segments`):(ar?'يُحدَّد النطاق بالأجزاء أو السور أو حدود الآيات في شاشة النطاق والأسئلة.':'Set it by juz, surah or ayah bounds in the scope screen.')}</div>
    </div>
    <Button size="sm" variant="outline" onClick={()=>window.dispatchEvent(new CustomEvent('mizan:open-scope-engine'))}>{defined?(ar?'تعديل':'Edit'):(ar?'تحديد':'Define')}</Button>
   </div>
  </div>
 </Control>;
};


/*
 * حالة الحفظ.
 *
 * نموذج هوية المسابقة يحفظ عند كل ضغطة مفتاح: لا زر حفظ، ولا مؤشر، ولا سطح يظهر فيه الفشل.
 * فالمستخدم يكتب اسم مسابقته ولا يعلم أوصل شيء أم لا، ويغادر الصفحة على أمل.
 *
 * وهذا المؤشر لا يطمئن من تلقاء نفسه: يقرأ حالة الحفظ الحقيقية. خطأ الكتابة المحلية يظهر
 * أحمر، ووضع القاعة يقول إن الحفظ على الجهاز والرفع مؤجَّل، ولا يقال «حُفظ» إلا حين لا يكون
 * هناك عطل ولا تأجيل.
 */
const SaveState=({store,ar}:{store:Store;ar:boolean})=>{
 const error=store.persistenceError;
 const at=store.competitionConfigUpdatedAt;
 const time=at?displayTime(at,ar):'';
 if(error)return <span role="alert" className="inline-flex items-center gap-1.5 rounded-full bg-[#F6E7E7] px-3 py-1.5 text-xs font-black text-[#7A2E2E]"><AlertTriangle className="w-3.5 h-3.5"/>{ar?(error.code==='QUOTA_EXCEEDED'?'ذاكرة المتصفح ممتلئة — لم يُحفظ':'تعذّر الحفظ على هذا الجهاز'):'Not saved'}</span>;
 if(store.isOffline)return <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-[#F5EDE2] px-3 py-1.5 text-xs font-black text-[#7a5a2f]"><WifiOff className="w-3.5 h-3.5"/>{ar?'محفوظ على الجهاز — يُرفع عند عودة الاتصال':'Saved locally — will upload'}</span>;
 return <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-[var(--emerald-soft)] px-3 py-1.5 text-xs font-black text-[color:var(--emerald)]"><Check className="w-3.5 h-3.5"/>{ar?(time?`حُفظ ${time}`:'يُحفظ تلقائيًا'):(time?`Saved ${time}`:'Saves automatically')}</span>;
};

const IdentitySection=({store,ar,focus}:{store:Store;ar:boolean;focus:Focus})=>{
 const c=store.competition;
 const [selected,setSelected]=useState(c.categories[0]?.id||'');
 const cat=c.categories.find(x=>x.id===selected);
 const [adding,setAdding]=useState(false);
 const IDENTITY_TABS=['info','categories','share'] as const;
 const [identityTab,setIdentityTab]=useState<'info'|'categories'|'share'>(()=>validTab(focus.tab,IDENTITY_TABS,'info'));
 useEffect(()=>{if(focus.tab&&IDENTITY_TABS.includes(focus.tab as any))setIdentityTab(focus.tab as any)},[focus.n]);
 const identityTabAnchor=useTabAnchor(identityTab);
 const emptyDraft=()=>({nameArabic:'',name:'',riwaya:DEFAULT_READING_VALUE,allowedRiwayat:[] as string[],memorizationScope:'',juzCount:'',minAge:'',maxAge:'',genderConstraint:'all' as 'all'|'male'|'female'});
 const [draft,setDraft]=useState(emptyDraft());
 useEffect(()=>{if(!selected&&c.categories[0])setSelected(c.categories[0].id);if(selected&&!c.categories.some(x=>x.id===selected))setSelected(c.categories[0]?.id||'')},[c.categories,selected]);
 const patch=(p:Partial<Competition>)=>store.updateCompetitionDetails(p);
 const patchCat=(p:Partial<Category>)=>cat&&store.updateCategory(cat.id,p);
 /* الاسم الإنجليزي كان يُملأ من العربي حين يُترك فارغًا، فظهر فيه «30» أو نصٌّ عربي. يُصلَح
    مرة واحدة إلى اسمٍ إنجليزي حقيقي مشتق من النطاق («Full Quran» أو «10 Juz»). */
 useEffect(()=>{c.categories.forEach((x,i)=>{const fixed=englishCategoryName(x,i);if(fixed!==x.name)store.updateCategory(x.id,{name:fixed})})},[c.categories.map(x=>`${x.id}:${x.name}`).join('|')]);
 const draftAgesInverted=Number(draft.minAge)>0&&Number(draft.maxAge)>0&&Number(draft.minAge)>Number(draft.maxAge);const saveCategory=()=>{if(!draft.nameArabic.trim()&&!draft.name.trim())return;if(draftAgesInverted)return;const passage={passageMode:'page_quarters' as const,pageQuarterUnits:1,ayatPerQuestion:undefined,pagePortion:undefined};const x=store.addCategory({nameArabic:draft.nameArabic.trim()||draft.name.trim(),name:draft.name.trim()||`Category ${c.categories.length+1}`,riwaya:draft.riwaya.trim()||DEFAULT_READING_VALUE,allowedRiwayat:draft.allowedRiwayat.length?draft.allowedRiwayat:undefined,memorizationScope:draft.memorizationScope.trim(),juzCount:Number(draft.juzCount)||0,targetDurationMinutes:c.ruleSet.questionDurationMinutes||8,minAge:Number(draft.minAge)>0?Number(draft.minAge):undefined,maxAge:Number(draft.maxAge)>0?Number(draft.maxAge):undefined,genderConstraint:draft.genderConstraint,...passage});setSelected(x.id);setDraft(emptyDraft());setAdding(false)};
 const [logoBusy,setLogoBusy]=useState(false); const [logoError,setLogoError]=useState(''); const visibleLogo=c.logoUrl&&!c.logoUrl.startsWith('data:')?c.logoUrl:undefined;
 const uploadLogo=async(file?:File)=>{if(!file||logoBusy)return;setLogoError('');setLogoBusy(true);try{const url=await uploadCompetitionLogo(c.organizationId,c.id,file);patch({logoUrl:url})}catch(err){const code=err instanceof Error?err.message:'';
  /* كان كل فشل — انقطاع شبكة، رفض صلاحية، تخزين غير مهيّأ — يُقال للمستخدم إن صيغة ملفه خاطئة. */
  setLogoError(code==='LOGO_TOO_LARGE'?(ar?'حجم الشعار يجب ألا يتجاوز 2 ميغابايت.':'Logo must be 2MB or smaller.')
   :code==='LOGO_TYPE_UNSUPPORTED'?(ar?'اختر ملف PNG أو JPG أو WebP أو SVG.':'Choose a PNG, JPG, WebP or SVG file.')
   :serverErrorLabel(code,ar))}finally{setLogoBusy(false)}};
 const removeLogo=async()=>{if(logoBusy)return;setLogoError('');setLogoBusy(true);try{if(isManagedBrandLogoUrl(c.logoUrl))await deleteCompetitionLogo(c.organizationId,c.id);patch({logoUrl:undefined})}catch{setLogoError(ar?'تعذّر حذف ملف الشعار من التخزين. أعد المحاولة بعد قليل.':'Could not remove the stored logo. Try again shortly.')}finally{setLogoBusy(false)}};
 return <div className="space-y-6"><div className="flex flex-wrap items-start justify-between gap-3"><SectionTitle top title={ar?'هوية المسابقة':'Competition identity'} subtitle={ar?'اسم المسابقة وفئاتها.':'Competition details are above; categories are added and saved independently below.'}/><SaveState store={store} ar={ar}/></div>
  {logoError&&<div role="alert" className="rounded-xl bg-[#f7ece9] px-4 py-3 text-xs font-bold text-[#874b43] mb-3">{logoError}</div>}
  {/* تسعة حقول هوية كانت تسبق إدارة الفئات في عمود واحد؛ التبويب يجعل كل مهمة شاشة. */}
  <div role="tablist" ref={identityTabAnchor} aria-label={ar?'أقسام الهوية':'Identity sections'} className="mizan-tabs">
   {([['info',ar?'بيانات المسابقة':'Competition details'],['categories',ar?`الفئات (${c.categories.length})`:`Categories (${c.categories.length})`],['share',ar?'رابط التسجيل':'Registration link']] as const).map(([id,label])=><button key={id} type="button" role="tab" aria-selected={identityTab===id} onClick={()=>setIdentityTab(id)} className={`mizan-tab ${identityTab===id?'is-active':''}`}>{label}</button>)}
  </div>
  {identityTab==='info'&&<>
  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 [&>*]:min-w-0"><TextControl kind="arabic" label={ar?'الاسم بالعربية':'Arabic name'} value={c.nameArabic} onChange={v=>patch({nameArabic:v})}/><TextControl kind="latin" label={ar?'الاسم بالإنجليزية':'English name'} value={c.name} onChange={v=>patch({name:v})}/><TimezoneControl ar={ar} value={c.timezone} onChange={v=>patch({timezone:v})}/><TextControl label={ar?'المكان':'Venue'} value={c.venueName} onChange={v=>patch({venueName:v})}/><TextControl type="date" label={ar?'بداية المسابقة':'Start date'} value={c.startDate} onChange={v=>patch({startDate:v})}/><TextControl type="date" label={ar?'نهاية المسابقة':'End date'} value={c.endDate} min={c.startDate||undefined} onChange={v=>patch({endDate:v})} error={c.startDate&&c.endDate&&c.endDate<c.startDate?(ar?'تاريخ النهاية يسبق تاريخ البداية.':'The end date is before the start date.'):undefined}/><TextControl kind={ar?'arabic':'latin'} label={ar?'اسم العلامة لهذه المسابقة':'Wordmark for this competition'} value={ar?(c.displayNameArabic||''):(c.displayName||'')} onChange={v=>patch(ar?{displayNameArabic:v||undefined}:{displayName:v||undefined})}/><Control label={ar?'شعار هذه المسابقة':'Competition logo'}><div className="rounded-xl border border-[#dcdad2] bg-white p-3"><div className="flex flex-col sm:flex-row sm:items-center gap-3">{visibleLogo?<img src={visibleLogo} alt={ar?'شعار المسابقة':'Competition logo'} className="w-16 h-16 rounded-xl object-contain border bg-white"/>:<div className="w-16 h-16 rounded-xl border border-dashed grid place-items-center text-xs text-[#5f6561]">{ar?'لا شعار':'No logo'}</div>}<label aria-disabled={logoBusy} className={`min-h-11 px-4 rounded-xl bg-[var(--emerald)] text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer ${logoBusy?'opacity-60 pointer-events-none':''}`}><FileUp className="w-4 h-4"/>{logoBusy?(ar?'جارٍ الحفظ…':'Saving…'):(visibleLogo?(ar?'استبدال الشعار':'Replace logo'):(ar?'رفع الشعار':'Upload logo'))}<input type="file" accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={e=>{void uploadLogo(e.target.files?.[0]);e.currentTarget.value=''}}/></label>{c.logoUrl&&<button type="button" disabled={logoBusy} onClick={()=>void removeLogo()} className="min-h-11 px-4 rounded-xl border text-xs font-black disabled:opacity-50">{ar?'حذف':'Remove'}</button>}</div><p className="mt-2 text-xs text-[color:var(--muted)]">{ar?'PNG أو JPG/JPEG أو WebP أو SVG — بحد أقصى 2MB. يُحفظ الملف في التخزين الفعلي ولا يُخزن داخل بيانات المسابقة.':'PNG, JPG/JPEG, WebP or SVG — max 2MB. The file is stored in object storage, never inside competition state.'}</p></div></Control></div>
  </>}
  {identityTab==='categories'&&<>
  <div className="border-t border-[#e5e3dc] pt-5"><div className="flex items-center justify-between gap-3"><div><div className="text-sm font-black">{ar?'الفئات':'Categories'}</div><p className="text-xs text-[color:var(--muted)] mt-1">{ar?'لا توجد فئة افتراضية. أضف الفئة التي تريدها ثم احفظها.':'There is no default category. Add the category you need, then save it.'}</p></div><button type="button" onClick={()=>setAdding(true)} className="min-h-11 px-3 rounded-xl inline-flex items-center gap-1 text-xs font-black text-[color:var(--emerald)] border border-[#cddbd3] bg-white"><Plus className="w-4 h-4"/>{ar?'فئة':'Category'}</button></div>{!c.categories.length&&!adding&&<div className="mt-4 rounded-xl bg-[var(--canvas)] p-5 text-center text-xs text-[color:var(--muted)]">{ar?'لا توجد فئات بعد. اضغط «+ فئة» لإضافة الأولى.':'No categories yet. Press “+ Category” to add the first one.'}</div>}{c.categories.length>0&&<div className="mizan-tabs mizan-tabs-sub mizan-tabs-fill mt-3" role="tablist">{c.categories.map(x=><button key={x.id} role="tab" aria-selected={selected===x.id&&!adding} onClick={()=>{setSelected(x.id);setAdding(false)}} className={`mizan-tab ${selected===x.id&&!adding?'is-active':''}`}>{ar?x.nameArabic:x.name}</button>)}</div>}</div>
  {adding&&<div className="rounded-2xl border border-[#cddbd3] bg-[#F7FAF8] p-4 sm:p-5 space-y-4"><div className="text-sm font-black">{ar?'إضافة فئة جديدة':'Add new category'}</div><div className="grid grid-cols-1 xl:grid-cols-2 gap-3 [&>*]:min-w-0"><TextControl kind="arabic" label={ar?'اسم الفئة عربي':'Arabic category'} value={draft.nameArabic} onChange={v=>setDraft(d=>({...d,nameArabic:v}))}/><TextControl kind="latin" label={ar?'اسم الفئة إنجليزي':'English category'} value={draft.name} onChange={v=>setDraft(d=>({...d,name:v}))}/><ReadingControl ar={ar} value={draft.riwaya} extra={draft.allowedRiwayat} onChange={v=>setDraft(d=>({...d,riwaya:v}))} onExtra={v=>setDraft(d=>({...d,allowedRiwayat:v}))}/><ScopeHandoff ar={ar} label={ar?'نطاق الحفظ':'Memorization range'}/><DraftNumber label={ar?'العمر الأدنى':'Minimum age'} max={100} value={draft.minAge} onChange={v=>setDraft(d=>({...d,minAge:v}))}/><DraftNumber label={ar?'العمر الأعلى':'Maximum age'} max={100} value={draft.maxAge} onChange={v=>setDraft(d=>({...d,maxAge:v}))}/>{draftAgesInverted&&<p role="alert" className="col-span-full text-[11px] font-bold text-[color:var(--danger)]">{ar?'العمر الأدنى أكبر من الأعلى — لن يُقبل أحد في هذه الفئة. صحّح النطاق للحفظ.':'The minimum age is above the maximum — nobody could register. Fix the range to save.'}</p>}<Control label={ar?'الجنس حسب الشروط':'Gender constraint'}><TinySelect value={draft.genderConstraint} onChange={v=>setDraft(d=>({...d,genderConstraint:v as any}))}><option value="all">{ar?'الكل':'All'}</option><option value="male">{ar?'رجال':'Male'}</option><option value="female">{ar?'نساء':'Female'}</option></TinySelect></Control></div><div className="rounded-xl bg-[#f0eee8] px-3 py-2 text-xs text-[color:var(--muted)]">{ar?'عدد الأسئلة والزمن التشغيلي يُداران داخليًا من سياسة المسابقة ولا يثقلان نموذج الفئة.':'Question count and operational timing are managed internally by competition policy, not by this category form.'}</div><div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={()=>{setDraft(emptyDraft());setAdding(false)}}>{ar?'إلغاء':'Cancel'}</Button><Button size="sm" disabled={!draft.nameArabic.trim()&&!draft.name.trim()} onClick={saveCategory}>{ar?'حفظ الفئة':'Save category'}</Button></div></div>}
  {!adding&&cat&&<div className="rounded-2xl bg-[#f4f2ec] p-4 sm:p-5 space-y-4"><div className="grid grid-cols-1 xl:grid-cols-2 gap-3 [&>*]:min-w-0"><TextControl kind="arabic" label={ar?'اسم الفئة عربي':'Arabic category'} value={cat.nameArabic} onChange={v=>patchCat({nameArabic:v})}/><TextControl kind="latin" label={ar?'اسم الفئة إنجليزي':'English category'} value={cat.name} onChange={v=>patchCat({name:v})}/><ReadingControl ar={ar} value={cat.riwaya} extra={cat.allowedRiwayat} onChange={v=>patchCat({riwaya:v})} onExtra={v=>patchCat({allowedRiwayat:v})}/><ScopeHandoff ar={ar} label={ar?'نطاق الحفظ':'Memorization range'} category={cat}/><NumberControl label={ar?'العمر الأدنى':'Minimum age'} max={100} value={cat.minAge||0} onChange={v=>patchCat({minAge:v||undefined})}/><NumberControl label={ar?'العمر الأعلى':'Maximum age'} max={100} value={cat.maxAge||0} onChange={v=>patchCat({maxAge:v||undefined})}/>{!!cat.minAge&&!!cat.maxAge&&cat.minAge>cat.maxAge&&<p role="alert" className="col-span-full text-[11px] font-bold text-[color:var(--danger)]">{ar?'العمر الأدنى أكبر من الأعلى — لن يُقبل أحد في هذه الفئة.':'The minimum age is above the maximum — nobody could register.'}</p>}<Control label={ar?'الجنس حسب الشروط':'Gender constraint'}><TinySelect value={cat.genderConstraint||'all'} onChange={v=>patchCat({genderConstraint:v as any})}><option value="all">{ar?'الكل':'All'}</option><option value="male">{ar?'رجال':'Male'}</option><option value="female">{ar?'نساء':'Female'}</option></TinySelect></Control></div>{(()=>{const categoryParticipants=store.participants.filter(p=>p.competitionId===c.id&&p.categoryId===cat.id);return <div className="flex flex-col items-end gap-2">{!!categoryParticipants.length&&<p className="text-xs leading-5 text-[color:var(--muted)] text-end">{ar?`لا تُحذف فئة مسجَّل فيها متسابقون (${categoryParticipants.length}). انقلهم إلى فئة أخرى أولًا.`:`A category with registered participants (${categoryParticipants.length}) cannot be removed. Move them to another category first.`}</p>}<Button size="sm" variant="ghost" disabled={!!categoryParticipants.length} onClick={()=>{if(store.removeCategory(cat.id))setSelected(c.categories.find(x=>x.id!==cat.id)?.id||'')}} icon={<Trash2 className="w-4 h-4"/>}>{ar?'حذف الفئة':'Remove category'}</Button></div>})()}</div>}
  </>}
  {identityTab==='share'&&<ShareRegistration c={c} ar={ar}/>}
 </div>;
};
const DraftNumber=({label,value,onChange,max}:{label:string;value:string;onChange:(v:string)=>void;max?:number})=><Control label={label}><input type="number" min="0" max={max} value={value} onChange={e=>{const raw=e.target.value.replace(/[^0-9.]/g,'');if(max===undefined||raw===''){onChange(raw);return}const n=Number(raw);onChange(Number.isFinite(n)&&n>max?String(max):raw)}} className="mizan-input text-sm font-semibold" dir="ltr"/></Control>;

const RegistrationSection=({ar,policy,patch,days}:{ar:boolean;policy:CompetitionPolicy;patch:(fn:(p:CompetitionPolicy)=>void)=>void;days?:{startDate:string;endDate:string}})=><div className="space-y-5"><SectionTitle title={ar?'التسجيل والشروط':'Registration & rules'} subtitle={ar?'ماذا يُطلب من المتسابق عند التسجيل.':'Participants see only the fields and rules used by this competition.'}/><div className="rounded-2xl border border-[#e2e0d8] bg-[#fbfaf7] p-4"><div className="text-xs font-black text-[#4e5752]">{ar?'طريقة اعتماد طلبات التسجيل':'Registration approval mode'}</div><p className="mt-1 text-xs leading-5 text-[color:var(--muted)]">{ar?'اخترها مرة واحدة من شروط المسابقة؛ بعدها لا يحتاج الموظف لتكرار الاعتماد يدويًا إذا كان الوضع تلقائيًا.':'Choose this once in the competition rules; automatic mode removes repetitive manual approval for eligible applications.'}</p><div className="mt-3 grid gap-2 sm:grid-cols-2"><button type="button" onClick={()=>patch(p=>{p.registration.autoApproveEligible=true})} className={`rounded-xl border p-3 text-start transition ${policy.registration.autoApproveEligible?'border-[color:var(--emerald)] bg-[var(--emerald-soft)]':'border-[#deddd6] bg-white hover:bg-[var(--canvas)]'}`}><div className="text-xs font-black">{ar?'اعتماد تلقائي':'Automatic approval'}</div><div className="mt-1 text-xs leading-5 text-[#626965]">{ar?'الطلب المطابق للشروط يُعتمد مباشرةً دون زر «اعتماد».':'Eligible applications are approved immediately without an Approve click.'}</div></button><button type="button" onClick={()=>patch(p=>{p.registration.autoApproveEligible=false})} className={`rounded-xl border p-3 text-start transition ${!policy.registration.autoApproveEligible?'border-[color:var(--emerald)] bg-[var(--emerald-soft)]':'border-[#deddd6] bg-white hover:bg-[var(--canvas)]'}`}><div className="text-xs font-black">{ar?'مراجعة قبل الاعتماد':'Review before approval'}</div><div className="mt-1 text-xs leading-5 text-[#626965]">{ar?'كل طلب يبقى في قائمة المراجعة حتى يعتمده الموظف.':'Every application stays in review until staff approve it.'}</div></button></div>{/*
   * الشرط الذي يُبطل الاعتماد التلقائي يُقال بحاله، ويُفتح مفتاحه هنا.
   *
   * كان «التحقق من الهوية» مفعَّلًا افتراضيًّا وبلا مفتاح في الشاشات كلها، وهو يُرسل كل
   * طلبٍ إلى المراجعة مهما اختار المنظّم. فيختار «اعتماد تلقائي» ولا يُعتمد شيء أبدًا،
   * والسطر الذي يشرح ذلك كان كلامًا عامًّا لا يقول إن الحال واقعةٌ عنده الآن.
   */}
{policy.registration.autoApproveEligible&&policy.registration.requireIdentityVerification
  ?<p className="mt-2 rounded-xl bg-[#F5EDE2] px-3 py-2 text-xs font-bold leading-5 text-[#725630]">{ar?'الاعتماد التلقائي لا يعمل الآن: «التحقق من الهوية» مطلوب، فكل طلب يذهب إلى المراجعة. أطفئه أدناه ليعمل الاعتماد التلقائي.':'Automatic approval is inactive: identity verification is required, so every application routes to review.'}</p>
  :<p className="mt-2 text-[11px] leading-5 text-[#6a706c]">{ar?'أي حالة أهلية غير محسومة تبقى للمراجعة حتى مع الاعتماد التلقائي.':'Unresolved eligibility still routes to review even in automatic mode.'}</p>}
<div className="mt-3 border-t border-[#e5e3dc] px-1"><Toggle value={policy.registration.requireIdentityVerification} onChange={v=>patch(p=>{p.registration.requireIdentityVerification=v})} label={ar?'تحقق من الهوية قبل الاعتماد':'Verify identity before approval'}/><Toggle value={policy.registration.requireGuardianForMinors} onChange={v=>patch(p=>{p.registration.requireGuardianForMinors=v})} label={ar?'ولي أمر للقاصر':'Guardian for minors'}/></div></div><div><div className="text-xs font-black text-[#606662] mb-2">{ar?'حقول التسجيل':'Registration fields'}</div><div className="divide-y divide-[#e5e3dc] border-y border-[#e5e3dc]">{policy.registration.fields.map((f,i)=><RegistrationFieldRow key={f.id} f={f} ar={ar} onVisible={v=>patch(p=>{p.registration.fields[i].visible=v})} onRequired={v=>patch(p=>{p.registration.fields[i].required=v})}/>)}</div><div className="mt-4"><RegistrationFormBuilder ar={ar} registration={policy.registration} onChange={mutate=>patch(p=>{mutate(p.registration)})} competitionDays={days}/><RegistrationPaymentsPanel/></div></div><div className="rounded-xl bg-[var(--amber-soft)] text-[#725630] p-3 text-xs">{ar?'شروط الفئة مثل العمر والجنس والنطاق تُطبّق فوق هذه الحقول، وأي حالة غير محسومة تذهب للمراجعة البشرية.':'Category rules such as age, gender and scope apply on top of these fields; unresolved cases go to human review.'}</div></div>;

/* مشاركة رابط تسجيل هذه المسابقة: زرّ نسخ كبير، ومشاركة، ورمز QR — والرابط الخام لا يُعرض
   إلا حين يمنع المتصفح النسخ فيحتاجه المستخدم لينسخه بيده. */
const ShareRegistration:React.FC<{c:Competition;ar:boolean}>=({c,ar})=>{
 const [copied,setCopied]=useState(false);
 const origin=typeof window!=='undefined'?window.location.origin:'';
 const link=`${origin}/#register?comp=${c.id}`;
 const [copyFailed,setCopyFailed]=useState(false);
 /* نسخٌ يمنعه المتصفح كان يمرّ بلا أثر: زرٌّ يُضغط فلا شيء يحدث ولا شيء يُقال. */
 const copy=async()=>{setCopyFailed(false);try{await navigator.clipboard.writeText(link);setCopied(true);window.setTimeout(()=>setCopied(false),1800)}catch{setCopyFailed(true)}};
 const canShare=typeof navigator!=='undefined'&&typeof (navigator as any).share==='function';
 const share=async()=>{try{await (navigator as any).share({title:bilingualName(c,ar),url:link})}catch{/* أغلق المستخدم نافذة المشاركة */}};
 /* الرابط كان يُنسخ ويُوزَّع دون أن يعرف أحد أن النسخة العامة لم تصل الخادم بعد: الصفحة
    تُعرض من ذاكرة جهاز الإدارة، ثم يردّ الخادم «لم نعثر على المسابقة» بعد ملء النموذج
    كاملًا. الحالة الآن تُفحص هنا، قبل أن يُرسَل الرابط لأحد، ومعها إصلاحٌ بضغطة واحدة. */
 const {checkPublicCompetitionPublished,republishPublicCompetition}=useAppStore();
 const [pub,setPub]=useState<'checking'|'published'|'missing'|'unknown'>('checking');
 const [pubNote,setPubNote]=useState('');
 const [publishing,setPublishing]=useState(false);
 const refreshPub=()=>{setPub('checking');setPubNote('');void checkPublicCompetitionPublished().then(out=>{setPub(out.state);setPubNote(out.reason)})};
 /* لا تربط الفحص بهوية الدالة القادمة من المتجر: تتغيّر مع كل notify فتدخل البطاقة في
    حلقة «نفحص…/منشور» مرئية كرجفة على الجوال. نعيد الفحص فقط عند تغيير المسابقة أو بطلب المستخدم. */
 useEffect(()=>{let alive=true;setPub('checking');setPubNote('');void checkPublicCompetitionPublished().then(out=>{if(alive){setPub(out.state);setPubNote(out.reason)}});return()=>{alive=false}},[c.id]);
 const republish=async()=>{setPublishing(true);setPubNote('');try{const out=await republishPublicCompetition();if(out.ok){setPub('published');setPubNote('')}else{setPubNote(out.reason);setPub('missing')}}finally{setPublishing(false)}};
 /* ثلاث حالات تُقال كما هي: منشور، وغير منشور، ولا نعلم. والثالثة لا تُلبس ثوب الثانية. */
 const tone=pub==='published'?'green':pub==='missing'?'amber':'grey';
 const pubLine=pub==='checking'?(ar?'نتأكد من الرابط…':'Checking the link…')
  :pub==='published'?(ar?'الرابط يعمل للجميع':'The link works for everyone')
  :pub==='missing'?(ar?'الرابط لم يُنشر بعد':'The link is not published yet')
  :(ar?'تعذّر التأكد من الرابط الآن':'Could not confirm the link right now');
 return <details className="mizan-surface group">
  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 sm:px-6 py-3 [&::-webkit-details-marker]:hidden"><h2 className="text-lg font-black">{ar?'رابط التسجيل':'Registration link'}</h2><span className="inline-flex items-center gap-1.5 text-xs font-black text-[color:var(--emerald)]">{ar?'عرض الرابط':'Show link'}<ChevronDown className="w-4 h-4 shrink-0 transition group-open:rotate-180" aria-hidden="true"/></span></summary>
  <div className="p-5 sm:p-6 pt-0 sm:pt-0"><div className="grid md:grid-cols-[1fr_auto] gap-6 items-center"><div className="min-w-0">
  <div className="mt-2 flex flex-wrap items-center gap-3"><span role="status" className={`inline-flex items-center gap-2 text-sm font-bold ${tone==='green'?'text-[color:var(--emerald)]':tone==='amber'?'text-[#7a5a2f]':'text-[#5f6763]'}`}><span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full ${TONE_DOT[tone]} ${pub==='checking'?'animate-pulse':''}`}/>{pubLine}</span>
   {pub==='missing'&&<Button size="sm" icon={<RadioTower className="w-4 h-4"/>} onClick={()=>void republish()} disabled={publishing}>{publishing?(ar?'جارٍ النشر…':'Publishing…'):(ar?'انشر الآن':'Publish now')}</Button>}
   {pub==='unknown'&&<Button size="sm" variant="ghost" onClick={refreshPub}>{ar?'حاول مجددًا':'Try again'}</Button>}</div>
  {pub==='missing'&&!!pubNote&&<p role="alert" className="text-xs font-bold text-[#874b43] mt-2 leading-6">{pubNote}</p>}
  <div className="mt-5 flex flex-wrap gap-2"><Button size="lg" icon={copied?<Check className="w-5 h-5"/>:<Copy className="w-5 h-5"/>} onClick={()=>void copy()}>{copied?(ar?'تم النسخ':'Copied'):(ar?'نسخ الرابط':'Copy link')}</Button>{canShare&&<Button size="lg" variant="outline" icon={<Share2 className="w-5 h-5"/>} onClick={()=>void share()}>{ar?'مشاركة':'Share'}</Button>}<a href={link} target="_blank" rel="noreferrer" className="mizan-btn mizan-btn-ghost inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-base font-semibold"><Globe2 className="w-5 h-5"/>{ar?'فتح':'Open'}</a></div>
  {copyFailed&&<div className="mt-3"><p role="alert" className="text-xs font-bold text-[#874b43]">{ar?'المتصفح منع النسخ. انسخ الرابط من هنا:':'The browser blocked copying. Copy the link from here:'}</p><input readOnly dir="ltr" value={link} onFocus={e=>e.currentTarget.select()} className="mizan-input mt-2 text-xs font-mono"/></div>}
  <p className="text-sm text-[#5f6763] mt-4">{ar?'أرسله للمتسابقين أو اطبع الرمز؛ يفتح التسجيل مباشرة.':'Send it to participants or print the code; it opens registration directly.'}</p>
 </div><div className="justify-self-center text-center"><div className="bg-white p-3 rounded-2xl border border-[#deddd6]"><RealQRCode value={link} size={150}/></div><div className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#5f6763]"><QrCode className="w-4 h-4"/>{ar?'امسح للتسجيل':'Scan to register'}</div></div></div></div></details>;
};

/*
 * الأسئلة — كل إعدادٍ في مكانٍ واحد.
 *
 * مفاتيح السحب الاختيارية (التكرار والتنوع والمتشابهات) حُذفت وصارت مفعّلة دائمًا، وقائمة
 * قائمة عبارات الختام حُذفت: العبارة ثابتة «حسبك» للجميع ويبقى مفتاح التنبيه الصوتي وحده.
 * و«مدة السؤال» انتقلت إلى هنا من معايير التحكيم لأنها إعداد سؤال لا إعداد درجة.
 */
const QuestionsSection=({store,ar,policy,patch}:{store:Store;ar:boolean;policy:CompetitionPolicy;patch:(fn:(p:CompetitionPolicy)=>void)=>void})=>{
 const r=store.competition.ruleSet;
 const reveal=policy.questions.secureReveal||{requireParticipantPresence:true,judgeApprovalMode:'all_assigned' as const};
 const opening=policy.questions.openingPrompt||{mode:'approved_reference_audio' as const,autoplay:true,usageScope:'opening_prompt'};
 const cue=policy.questions.transitionCue||{enabled:true,phraseArabic:FIXED_END_PHRASE,phraseEnglish:FIXED_END_PHRASE,autoAdvanceDelayMs:900};
 return <div className="space-y-5"><SectionTitle title={ar?'السحب العادل والأسئلة':'FairDraw & questions'} subtitle={ar?'كم سؤالًا، وكم دقيقة، ومتى يُكشف السؤال.':'How many questions, how long, and when a question is revealed.'}/>
  {/* السحب العادل يُثبت قابلية إعادة الإنتاج؛ هذا السطر يقيس ما لا يقيسه: تكافؤ الحِمل بين الأطقم. */}
  <FairDrawParityNote ar={ar}/>
  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4"><Control label={ar?'طريقة السحب':'Draw mode'} hint={<Hint ar={ar} text={ar?'السحب العادل: يختار الأسئلة بطريقة يمكن إعادتها والتحقق منها لاحقًا، فلا يشك أحد في الاختيار.':'FairDraw picks questions in a way that can be replayed and checked later, so no one doubts the draw.'}/>}><TinySelect value={policy.questions.drawMode} onChange={v=>patch(p=>{p.questions.drawMode=v as any})}><option value="fairdraw">{ar?'السحب العادل القابل للتحقق':'FairDraw'}</option><option value="pure_random">{ar?'عشوائي':'Pure random'}</option><option value="manual_approved">{ar?'معتمد يدوي':'Approved manual'}</option><option value="hybrid">{ar?'هجين':'Hybrid'}</option></TinySelect></Control><NumberControl label={ar?'عدد الأسئلة':'Questions'} value={policy.questions.questionsPerParticipant} onChange={v=>patch(p=>{p.questions.questionsPerParticipant=Math.max(1,v)})}/><NumberControl label={ar?'مدة السؤال بالدقائق':'Question minutes'} value={r.questionDurationMinutes} onChange={v=>store.updateRuleSet({questionDurationMinutes:Math.max(1,v)})}/><NumberControl label={ar?'الصعوبة المستهدفة':'Target difficulty'} step={0.1} min={1} max={5} value={policy.questions.targetDifficulty} onChange={v=>patch(p=>{p.questions.targetDifficulty=v})} hint={ar?'متوسط صعوبة أسئلة المتسابق على سلّم من 1 (أسهل) إلى 5 (أصعب).':'Average difficulty of a participant’s questions, on a 1 (easiest) to 5 (hardest) scale.'}/><NumberControl label={ar?'هامش الصعوبة المسموح':'Allowed difficulty spread'} step={0.05} min={0} max={4} value={policy.questions.difficultyTolerance} onChange={v=>patch(p=>{p.questions.difficultyTolerance=Math.max(0,v)})} hint={ar?`كم يُسمح للسؤال أن يبتعد عن الصعوبة المستهدفة صعودًا أو نزولًا. بالإعداد الحالي تُقبل الأسئلة بين ${quantize(Math.max(1,policy.questions.targetDifficulty-policy.questions.difficultyTolerance),0.05)} و${quantize(Math.min(5,policy.questions.targetDifficulty+policy.questions.difficultyTolerance),0.05)}.`:`Currently ${quantize(Math.max(1,policy.questions.targetDifficulty-policy.questions.difficultyTolerance),0.05)}–${quantize(Math.min(5,policy.questions.targetDifficulty+policy.questions.difficultyTolerance),0.05)} is accepted.`}/></div>
  <div className="grid lg:grid-cols-3 gap-3"><div className="mizan-surface p-4"><div className="mizan-kicker">{ar?'منع كشف السؤال مبكرًا':'SECURE REVEAL'}</div><div className="mt-3"><Toggle value={reveal.requireParticipantPresence} onChange={v=>patch(p=>{p.questions.secureReveal={...reveal,requireParticipantPresence:v}})} label={ar?'لا كشف قبل وجود المتسابق أمام اللجنة':'Require participant presence'}/></div><Control label={ar?'موافقة المحكمين':'Judge approval'}><TinySelect value={reveal.judgeApprovalMode} onChange={v=>patch(p=>{p.questions.secureReveal={...reveal,judgeApprovalMode:v as 'all_assigned'|'minimum'}})}><option value="all_assigned">{ar?'جميع المحكمين المكلّفين':'All assigned judges'}</option><option value="minimum">{ar?'حد أدنى محدد':'Configured minimum'}</option></TinySelect></Control>{reveal.judgeApprovalMode==='minimum'&&<div className="mt-3"><NumberControl label={ar?'الحد الأدنى للموافقات':'Minimum approvals'} value={reveal.minimumApprovals||1} onChange={v=>patch(p=>{p.questions.secureReveal={...reveal,minimumApprovals:Math.max(1,v)}})}/></div>}</div><div className="mizan-surface p-4"><div className="mizan-kicker">{ar?'بداية التلاوة':'OPENING AYAH'}</div><div className="mt-3"><Toggle value={opening.autoplay} onChange={v=>patch(p=>{p.questions.openingPrompt={...opening,autoplay:v}})} label={ar?'تشغيل أول آية تلقائيًا بعد كشف السؤال':'Autoplay first ayah after reveal'}/></div><p className="text-xs leading-5 text-[color:var(--muted)] mt-3">{ar?'بصوت القارئ المعتمد — لا يُحوَّل النص القرآني إلى صوت آليًا.':'From the approved reciter — Quran audio is never synthesized.'}</p></div><div className="mizan-surface p-4"><div className="mizan-kicker">{ar?'إنهاء الموضع':'PASSAGE END'}</div><div className="mt-3 rounded-xl bg-[#F7FAF8] border border-[#d9e4de] py-3 text-center text-2xl font-black text-[color:var(--emerald)]" lang="ar">«{FIXED_END_PHRASE}»</div><div className="mt-2"><Toggle value={cue.enabled} onChange={v=>patch(p=>{p.questions.transitionCue={...cue,enabled:v,phraseArabic:FIXED_END_PHRASE,phraseEnglish:FIXED_END_PHRASE}})} label={ar?'التنبيه الصوتي':'Audio cue'}/></div></div></div>
 </div>;
};

const JudgingSection=({store,ar,policy,patch,focus}:{store:Store;ar:boolean;policy:CompetitionPolicy;patch:(fn:(p:CompetitionPolicy)=>void)=>void;focus:Focus})=>{
 const r=store.competition.ruleSet;
 const specialtyOptions=useMemo(()=>judgeSpecialtyOptions(r.criteria,ar),[r.criteria,ar]);
 /*
  * لا تجميد ولا «لائحة».
  *
  * كانت المعايير تُقفل تلقائيًا عند أول جلسة ولا تُفتح أبدًا — فجلسةُ تجربةٍ واحدة تحبس
  * الجهة عن تعديل معاييرها إلى الأبد. والجهة صاحبةُ معاييرها، وأثرُ كل تعديل محفوظ في
  * نسخة المعايير وفي سجلّ التدقيق؛ وهو ما يُحتجّ به عند المراجعة، لا قفلٌ يمنع التصحيح.
  */
 const setCriteria=(criteria:typeof r.criteria)=>store.updateRuleSet({criteria});
 const patchCriterion=(i:number,next:Partial<(typeof r.criteria)[number]>)=>{const criteria=[...r.criteria];criteria[i]={...criteria[i],...next};setCriteria(criteria)};
 const addCriterion=()=>setCriteria([...r.criteria,{id:`criterion-${Date.now()}`,name:'',nameArabic:'معيار جديد',maxScore:10,weight:0,assignedJudgeType:'all'}]);
 const removeCriterion=(id:string)=>{if(r.criteria.length<=1)return;setCriteria(r.criteria.filter(c=>c.id!==id));patch(p=>{p.judging.actions.forEach(a=>{if(a.criterion===id){a.criterion='custom';a.enabled=false}})})};
 /* كانت السياسة كلها صفحة واحدة متراصة: معايير وأزرار ومفاتيح وإعدادات في عمود لا ينتهي.
    التقسيم إلى ثلاث تبويبات معنوي لا تجميلي: «المعايير» هي جدول الدرجات، و«الإعداد» بنية
    اللجان والغرفة العمياء، و«النزاهة» مفاتيح السلوك التي تغيّر ما يمكن إثباته بعد المسابقة. */
 const JUDGING_TABS=['rubric','actions','setup'] as const;
 const [judgingTab,setJudgingTab]=useState<'rubric'|'actions'|'setup'>(()=>validTab(focus.tab,JUDGING_TABS,'rubric'));
 useEffect(()=>{if(focus.tab&&JUDGING_TABS.includes(focus.tab as any))setJudgingTab(focus.tab as any)},[focus.n]);
 const judgingTabAnchor=useTabAnchor(judgingTab);
 const judgingTabs=[
  {id:'rubric' as const,label:ar?'معايير الدرجة':'Score criteria'},
  {id:'actions' as const,label:ar?'أزرار المحكم':'Judge actions'},
  {id:'setup' as const,label:ar?'إعداد التحكيم':'Judging setup'},
 ];
 const totalMax=r.criteria.reduce((s,c)=>s+(Number(c.maxScore)||0),0);
 return <div className="space-y-5">
  <SectionTitle title={ar?'سياسة التحكيم':'Judging policy'} subtitle={ar?'معايير التحكيم وأزرار المحكّم — كما تريدها.':'Build this competition’s criteria and judge actions from its own rulebook; MIZAN imposes no scoring schema.'}/>
  <div role="tablist" ref={judgingTabAnchor} aria-label={ar?'أقسام سياسة التحكيم':'Judging policy sections'} className="mizan-tabs">
   {judgingTabs.map(t=><button key={t.id} type="button" role="tab" aria-selected={judgingTab===t.id} onClick={()=>setJudgingTab(t.id)} className={`mizan-tab ${judgingTab===t.id?'is-active':''}`}>{t.label}</button>)}
  </div>
  {judgingTab==='rubric'&&<div className="space-y-5">
   {/*
     * معايير فارغة لا يُحكَّم بها: المحكّم يجلس أمام سطحٍ لا درجة فيه. بوابة الجاهزية
     * تمنع التشغيل، لكن المنع هناك يُكتشف متأخرًا — فيُقال هنا حيث تُحرَّر المعايير.
     */}
   {!r.criteria.length&&<div role="alert" className="rounded-2xl border border-[#e0c6c1] bg-[#F9F0EE] px-4 py-3 text-[13px] font-bold leading-6 text-[#8a3f34]">
    {ar
     ?'لا توجد معايير تحكيم بعد، فلا شيء يُحتسب للمتسابق ولا يرى المحكّم درجةً يضعها. أضف معيارًا واحدًا على الأقل بزرّ «+ معيار» قبل أي جلسة.'
     :'No judging criteria yet, so nothing can be scored and a judge sees no field to fill. Add at least one with “+ Criterion” before any session.'}
   </div>}
   <div className="rounded-2xl border border-[#dfddd6] overflow-hidden">
    <div className="px-4 py-3 bg-[var(--canvas)] flex items-center justify-between gap-3">
     <div>
      <div className="text-xs font-black text-[#303733]">{ar?'معايير التحكيم':'Judging criteria'}</div>
      <div className="text-xs text-[color:var(--muted)] mt-1">{ar?'اختصاص المحكم مشتق من هذه المعايير؛ إذا أضفت معيارًا جديدًا سيظهر كخيار للمحكمين تلقائيًا. وتبقى قابلة للتعديل في أي وقت.':'Judge specialties come from these criteria; new criteria become judge specialty choices automatically.'}</div>
     </div>
     <div className="flex items-center gap-3 shrink-0">
      <span className="rounded-full bg-[var(--emerald-soft)] px-2.5 py-1 text-xs font-black text-[color:var(--emerald)]">{ar?`المجموع ${totalMax}`:`Total ${totalMax}`}</span>
      <button type="button" onClick={addCriterion} className="flex items-center gap-1 text-xs font-black text-[color:var(--emerald)] disabled:opacity-40"><Plus className="w-3.5 h-3.5"/>{ar?'معيار':'Criterion'}</button>
     </div>
    </div>
    <div className="divide-y divide-[#e5e3dc]">
     {r.criteria.map((c,i)=><div key={c.id} className="p-3 sm:p-4">
      <div className="flex items-start gap-2">
       <div className="flex-1 grid sm:grid-cols-2 gap-2 [&>*]:min-w-0">
        <label className="block"><span className="mizan-field-label">{ar?'اسم المعيار (عربي)':'Criterion name (Arabic)'}</span><input value={c.nameArabic} onChange={e=>patchCriterion(i,{nameArabic:e.target.value})} className="mizan-input text-xs font-bold"/></label>
        <label className="block"><span className="mizan-field-label">{ar?'الاسم (إنجليزي)':'Name (English)'}</span><input value={c.name} onChange={e=>patchCriterion(i,{name:e.target.value})} className="mizan-input text-xs"/></label>
       </div>
       <button type="button" disabled={r.criteria.length<=1} onClick={()=>removeCriterion(c.id)} aria-label={ar?'حذف المعيار':'Remove criterion'} className="w-11 h-11 shrink-0 rounded-lg hover:bg-[#f2e8e5] disabled:opacity-25 text-[#9a5d54] grid place-items-center"><Trash2 className="w-4 h-4"/></button>
      </div>
      <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-[104px_104px_minmax(0,1fr)] gap-2 [&>*]:min-w-0">
       <label className="block"><span className="mizan-field-label">{ar?'الدرجة القصوى':'Max score'}</span><input type="number" min="0" step=".25" value={c.maxScore} onChange={e=>patchCriterion(i,{maxScore:Math.max(0,Number(e.target.value))})} className="mizan-input text-xs"/></label>
       <label className="block"><span className="mizan-field-label inline-flex items-center gap-1.5">{ar?'الوزن (0–1)':'Weight (0–1)'}<Hint ar={ar} text={ar?'يُقرأ الوزن في مختبر الجاهزية والمحاكاة لتقدير أثر كل معيار. الدرجة القصوى هي ما يضعه المحكّم.':'Weight is read by the readiness simulation to estimate each criterion’s influence. The max score is what the judge enters.'}/></span><input type="number" min="0" max="1" step=".05" value={c.weight} onChange={e=>patchCriterion(i,{weight:Math.max(0,Math.min(1,Number(e.target.value)))})} className="mizan-input text-xs"/></label>
       <label className="block col-span-2 sm:col-span-1"><span className="mizan-field-label">{ar?'اختصاص المحكم':'Judge specialty'}</span><select value={c.assignedJudgeType||'all'} onChange={e=>patchCriterion(i,{assignedJudgeType:e.target.value as any})} className="mizan-input text-xs"><option value="all">{ar?'كل المحكمين':'All judges'}</option>{specialtyOptions.filter(x=>x.id!=='all').map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
      </div>
     </div>)}
    </div>
   </div>
   <div className="grid sm:grid-cols-2 gap-4"><NumberControl label={ar?'الحد الأدنى للنجاح':'Minimum pass'} min={0} max={100} value={r.minimumPassingScore} onChange={v=>store.updateRuleSet({minimumPassingScore:v})}/></div>
  </div>}
  {judgingTab==='actions'&&<div className="space-y-5">
   <div className="rounded-2xl border border-[#dfddd6] overflow-hidden">
    <div className="px-4 py-3 bg-[var(--canvas)] flex items-center justify-between gap-3">
     <div>
      <div className="text-xs font-black text-[#303733]">{ar?'أزرار المحكم':'Judge actions'}</div>
      <div className="text-xs text-[color:var(--muted)] mt-1">{ar?'اربط كل زر بمعيار من معاييرك، أو اجعله مخصصًا بلا خصم على معيار.':'Bind each action to one of your criteria, or keep it custom.'}</div>
     </div>
     <button type="button" onClick={()=>patch(p=>p.judging.actions.push({id:`custom-${Date.now()}`,eventType:`custom_${Date.now()}`,labelArabic:'إجراء',labelEnglish:'Action',shortArabic:'إجراء',shortEnglish:'Action',criterion:r.criteria[0]?.id||'custom',penalty:0,enabled:true,icon:'custom'}))} className="flex items-center gap-1 text-xs font-bold text-[color:var(--emerald)] shrink-0"><Plus className="w-3.5 h-3.5"/>{ar?'إجراء':'Action'}</button>
    </div>
    <div className="divide-y divide-[#e5e3dc]">
     {policy.judging.actions.map((a,i)=><div key={a.id} className={`p-3 sm:p-4 ${a.enabled?'':'opacity-60'}`}>
      <div className="flex items-start gap-2">
       <label className="block flex-1 min-w-0"><span className="mizan-field-label">{ar?'اسم الزر':'Action label'}</span><input value={ar?a.labelArabic:a.labelEnglish} onChange={e=>patch(p=>{if(ar)p.judging.actions[i].labelArabic=e.target.value;else p.judging.actions[i].labelEnglish=e.target.value})} className="mizan-input text-sm font-bold"/></label>
       <div className="flex items-center gap-1.5 pt-5 shrink-0">
        <Chip active={a.enabled} onClick={()=>patch(p=>{p.judging.actions[i].enabled=!p.judging.actions[i].enabled})}>{a.enabled?(ar?'مفعّل':'On'):(ar?'متوقف':'Off')}</Chip>
        <button type="button" onClick={()=>patch(p=>{p.judging.actions=p.judging.actions.filter((_,x)=>x!==i)})} aria-label={ar?'حذف الإجراء':'Remove action'} className="w-11 h-11 rounded-lg hover:bg-[#f2e8e5] text-[#9a5d54] grid place-items-center"><Trash2 className="w-4 h-4"/></button>
       </div>
      </div>
      <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)_104px] gap-2 [&>*]:min-w-0">
       <label className="block"><span className="mizan-field-label">{ar?'المعيار المرتبط':'Bound criterion'}</span><select value={a.criterion} onChange={e=>patch(p=>{p.judging.actions[i].criterion=e.target.value})} className="mizan-input text-xs">{r.criteria.map(c=><option key={c.id} value={c.id}>{bilingualName(c,ar)}</option>)}<option value="custom">{ar?'مخصص بلا معيار':'Custom / no criterion'}</option></select></label>
       <label className="block"><span className="mizan-field-label">{ar?'قيمة الخصم':'Penalty'}</span><input type="number" step=".25" min="0" value={a.penalty} onChange={e=>patch(p=>{p.judging.actions[i].penalty=Math.max(0,Number(e.target.value))})} className="mizan-input text-xs"/></label>
      </div>
     </div>)}
    </div>
   </div>
  </div>}
  {judgingTab==='setup'&&<div className="space-y-4">
   <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 [&>*]:min-w-0">
    <NumberControl label={ar?'عدد المحكمين':'Judges per panel'} min={1} max={15} value={r.judgesCountPerPanel} onChange={v=>store.updateRuleSet({judgesCountPerPanel:Math.max(1,Math.min(15,v))},{allowWhenFrozen:true})}/>
    {(()=>{const level=resolveBlindness(policy.judging).level;const info=BLIND_LEVELS.find(x=>x.id===level);return <div className="rounded-2xl border border-[#dfe5e1] bg-[#f8faf8] p-4"><Control label={ar?'الغرفة العمياء':'Blind chamber'}><TinySelect value={level} onChange={v=>patch(p=>{p.judging.blindnessLevel=v as any;p.judging.identityVisibility=v==='OFF'?'full':'code_only'})}>{BLIND_LEVELS.map(x=><option key={x.id} value={x.id}>{ar?x.labelArabic:x.labelEnglish}</option>)}</TinySelect></Control><p className="mt-2 text-xs leading-5 text-[color:var(--muted)]">{ar?info?.noteArabic:info?.noteEnglish}</p><p className="mt-1 text-xs leading-5 text-[color:var(--muted)]">{ar?'إخفاء الاسم وحده لا يكفي: الجنسية والجهة والرواية قنوات استدلال أيضًا. ويُسجَّل إثبات أن كل محكّم أقفل قبل كشف الهوية.':'Hiding the name alone is not enough: origin, affiliation and riwaya infer identity too. A proof records that every judge locked before identity was revealed.'}</p></div>})()}
   </div>
  </div>}
 </div>;
};

const AppealsSection=({ar,policy,patch}:{ar:boolean;policy:CompetitionPolicy;patch:(fn:(p:CompetitionPolicy)=>void)=>void})=><div className="space-y-5"><SectionTitle title={ar?'سياسة الاعتراض':'Appeals policy'} subtitle={ar?'هل يُسمح بالاعتراض، ومدته، ومن يراجعه.':'Each competition decides whether appeals exist, their window, grounds and reviewer.'}/><div className="mizan-surface-soft px-4"><Toggle value={policy.appeals.enabled} onChange={v=>patch(p=>{p.appeals.enabled=v})} label={ar?'الاعتراضات مفعلة':'Appeals enabled'}/><Toggle value={policy.appeals.allowScoreChange} onChange={v=>patch(p=>{p.appeals.allowScoreChange=v})} label={ar?'يمكن أن ينتج تعديل درجة بعد قرار بشري':'Human appeal decision may change score'}/></div>{policy.appeals.enabled&&<div className="grid sm:grid-cols-2 gap-4"><NumberControl label={ar?'النافذة بالساعات':'Window hours'} value={policy.appeals.windowHours} onChange={v=>patch(p=>{p.appeals.windowHours=Math.max(1,v)})}/><Control label={ar?'المراجع':'Reviewer'}><TinySelect value={policy.appeals.reviewerRole} onChange={v=>patch(p=>{p.appeals.reviewerRole=v as any})}><option value="head_judge">{ar?'رئيس التحكيم':'Head Judge'}</option><option value="committee">{ar?'اللجنة':'Committee'}</option></TinySelect></Control></div>}<div><div className="text-xs font-black text-[#606662] mb-2">{ar?'الأسباب المسموحة':'Allowed grounds'}</div><div className="flex flex-wrap gap-2">{policy.appeals.grounds.map(g=><Badge key={g} variant="neutral" dot={false}>{uiToken(g,ar)}</Badge>)}</div></div></div>;


/*
 * المراكز ونِسَبها.
 *
 * تُكتب قبل المسابقة لا بعدها، فيعرف المتسابق ما يعنيه «الأول» قبل أن يبدأ. والحجب خيارٌ
 * صريح لكل مركز: إما يُحجب إن لم يبلغ العتبةَ أحد، وإما يُمنح لأعلى الحاضرين.
 */
const AwardsSection=({ar,policy,patch}:{ar:boolean;policy:CompetitionPolicy;patch:(fn:(p:CompetitionPolicy)=>void)=>void})=>{
 const awards=normalizeAwardPolicy(policy.results.awards||DEFAULT_AWARD_POLICY);
 const issues=validateAwardPolicy(awards,ar);
 const setPlaces=(places:AwardPlace[])=>patch(p=>{p.results.awards={...awards,places:places.map((x,i)=>({...x,rank:i+1}))}});
 const patchPlace=(index:number,next:Partial<AwardPlace>)=>setPlaces(awards.places.map((x,i)=>i===index?{...x,...next}:x));
 return <div className="space-y-5">
  <SectionTitle title={ar?'المراكز والنِّسَب':'Places & thresholds'} subtitle={ar?'لكل مركز نسبة دنيا؛ من لم يبلغها لا يناله.':'Each place carries a published percentage. Nobody below it takes the place; it is withheld rather than handed down.'}/>
  {!!issues.length&&<div role="alert" className="rounded-xl bg-[#F6E7E7] text-[#7A2E2E] px-3.5 py-3 text-[13px] font-bold leading-6">{issues.map(x=><div key={x}>{x}</div>)}</div>}
  <ul className="space-y-2">
   {awards.places.map((place,index)=><li key={`${place.rank}-${index}`} className="rounded-2xl border border-[#e4e2da] bg-white p-3.5">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">
     <Control label={ar?`اسم المركز ${index+1}`:`Place ${index+1} title`}>
      <input value={ar?place.titleArabic:place.titleEnglish} onChange={e=>patchPlace(index,ar?{titleArabic:e.target.value}:{titleEnglish:e.target.value})} className="mizan-input text-sm"/>
     </Control>
     <NumberControl label={ar?'النسبة المطلوبة ٪':'Required %'} min={0} max={100} step={0.5} value={place.minimumPercentage} onChange={v=>patchPlace(index,{minimumPercentage:v})}/>
     <NumberControl label={ar?'عدد المقاعد':'Seats'} min={1} max={50} value={place.seats} onChange={v=>patchPlace(index,{seats:v})}/>
     <Control label={ar?'إذا لم يبلغها أحد':'If nobody reaches it'}>
      <TinySelect value={place.whenUnmet} onChange={v=>patchPlace(index,{whenUnmet:v as AwardPlace['whenUnmet']})}>
       <option value="withhold">{ar?'يُحجب المركز':'Withhold the place'}</option>
       <option value="award_anyway">{ar?'يُمنح لأعلى المتقدّمين':'Award to the highest anyway'}</option>
      </TinySelect>
     </Control>
     <div className="sm:col-span-2 xl:col-span-4">
      <Control label={ar?'الجائزة المعلنة للجمهور (اختياري — تظهر في صفحة المسابقة)':'Prize shown publicly (optional — appears on the competition page)'}>
       <input maxLength={80} value={(ar?place.prizeArabic:place.prizeEnglish)||''} onChange={e=>patchPlace(index,ar?{prizeArabic:e.target.value}:{prizeEnglish:e.target.value})} placeholder={ar?'مثال: ٥٠٠ د.ك ودرع':'e.g. 500 KWD and a trophy'} className="mizan-input text-sm"/>
      </Control>
     </div>
    </div>
    <div className="mt-2 flex justify-end">
     <Button size="sm" variant="ghost" disabled={awards.places.length<=1} icon={<Trash2 className="w-4 h-4"/>} onClick={()=>setPlaces(awards.places.filter((_,i)=>i!==index))}>{ar?'حذف المركز':'Remove place'}</Button>
    </div>
   </li>)}
  </ul>
  <div className="flex justify-end">
   <Button size="sm" variant="outline" icon={<Plus className="w-4 h-4"/>} onClick={()=>setPlaces([...awards.places,{rank:awards.places.length+1,titleArabic:`المركز ${awards.places.length+1}`,titleEnglish:`Place ${awards.places.length+1}`,minimumPercentage:Math.max(0,(awards.places[awards.places.length-1]?.minimumPercentage??95)-2),seats:1,whenUnmet:'withhold'}])}>{ar?'إضافة مركز':'Add place'}</Button>
  </div>
  <div className="grid sm:grid-cols-2 gap-4 items-start">
   <NumberControl label={ar?'عتبة «ضمن المنافسة» ٪':'“In contention” threshold %'} min={0} max={100} step={0.5} value={awards.competingThresholdPercentage} onChange={v=>patch(p=>{p.results.awards={...awards,competingThresholdPercentage:v}})} hint={ar?'من بلغها ولم ينل مركزًا تُكتب له «ضمن المنافسة» بنسبته، لا مجرد مشاركة.':'Anyone at or above it, without a place, is recorded as “in contention” with their percentage rather than plain participation.'}/>
   <div className="mizan-surface-soft px-4"><Toggle value={awards.showCompetingOnCertificate} onChange={v=>patch(p=>{p.results.awards={...awards,showCompetingOnCertificate:v}})} label={ar?'إظهار «ضمن المنافسة» في الشهادة':'Show “in contention” on the certificate'}/></div>
  </div>
 </div>;
};
const ResultPolicySection=({ar,policy,patch}:{ar:boolean;policy:CompetitionPolicy;patch:(fn:(p:CompetitionPolicy)=>void)=>void})=><div className="space-y-5"><SectionTitle title={ar?'النتائج والاعتماد':'Results & sealing'} subtitle={ar?'متى وكيف تظهر النتيجة.':'Visibility can be immediate, private, delayed or ceremony-only.'}/><div className="grid sm:grid-cols-2 gap-4"><Control label={ar?'الإظهار':'Visibility'}><TinySelect value={policy.results.visibility} onChange={v=>patch(p=>{p.results.visibility=v as any})}><option value="immediate">{ar?'فوري':'Immediate'}</option><option value="after_committee">{ar?'بعد اللجنة':'After committee'}</option><option value="after_round">{ar?'بعد الجولة':'After round'}</option><option value="ceremony_only">{ar?'الحفل فقط':'Ceremony only'}</option><option value="private_only">{ar?'خاص':'Private only'}</option></TinySelect></Control><Control label={ar?'الترتيب العام':'Leaderboard'}><TinySelect value={policy.results.publicLeaderboard} onChange={v=>patch(p=>{p.results.publicLeaderboard=v as any})}><option value="disabled">{ar?'متوقف':'Disabled'}</option><option value="top_only">{ar?'الأوائل فقط':'Top only'}</option><option value="full">{ar?'كامل':'Full'}</option></TinySelect></Control><Control label={ar?'التأهل':'Qualification'}><TinySelect value={policy.results.qualificationRule} onChange={v=>patch(p=>{p.results.qualificationRule=v as any})}><option value="top_n">{ar?'أعلى عدد محدد':'Top N'}</option><option value="minimum_score">{ar?'حد أدنى':'Minimum score'}</option><option value="custom">{ar?'مخصص':'Custom'}</option></TinySelect></Control><NumberControl label={ar?'قيمة التأهل':'Qualification value'} value={policy.results.qualificationValue} onChange={v=>patch(p=>{p.results.qualificationValue=v})}/></div><div className="mizan-surface-soft px-4"><Toggle value={policy.results.requireDualApprovalToSeal} onChange={v=>patch(p=>{p.results.requireDualApprovalToSeal=v})} label={ar?'اعتمادان مستقلان قبل الختم':'Two independent approvals before seal'}/></div><div><div className="mb-2 flex items-center gap-1.5 text-xs font-black text-[#606662]">{ar?'قواعد كسر التعادل':'Tie-break order'}<Hint ar={ar} text={ar?'إذا تساوت درجتان، تُطبَّق هذه القواعد بالترتيب حتى يتحدد الأعلى.':'If two scores tie, these rules apply in order until one ranks higher.'}/></div><div className="flex flex-wrap gap-2">{policy.results.tieBreakRules.map((x,i)=><Badge key={`${x}-${i}`} variant="neutral" dot={false}>{i+1}. {uiToken(x,ar)}</Badge>)}</div></div><div className="border-t border-[#e9e7e0] pt-5"><AwardsSection ar={ar} policy={policy} patch={patch}/></div></div>;

const CertificateSection=({store,ar,policy,patch}:{store:Store;ar:boolean;policy:CompetitionPolicy;patch:(fn:(p:CompetitionPolicy)=>void)=>void})=>{
 const cp=policy.certificates;const brand=store.organization.brand;const title=ar?(cp.titleArabic||'شهادة'):(cp.titleEnglish||'Certificate');const award=ar?(cp.awardTextArabic||''):(cp.awardTextEnglish||'');const orgName=ar?(brand.displayNameArabic||brand.nameArabic):(brand.displayName||brand.name);const competitionName=bilingualName(store.competition,ar);const verifyLink=`${typeof window!=='undefined'?window.location.origin:''}/#verify`;
 return <div className="space-y-5"><SectionTitle title={ar?'الشهادة':'Certificate'} subtitle={ar?'نص الشهادة وشكلها.':'Compose a calm official certificate; MIZAN adds digital verification without exposing technical noise.'}/><div className="grid xl:grid-cols-[1fr_.85fr] gap-5 items-start"><div className="space-y-4"><div className="mizan-surface-soft px-4"><Toggle value={cp.enabled} onChange={v=>patch(p=>{p.certificates.enabled=v})} label={ar?'الشهادات مفعلة':'Certificates enabled'}/><Toggle value={cp.autoIssue} onChange={v=>patch(p=>{p.certificates.autoIssue=v})} label={ar?'إصدار تلقائي بعد الإغلاق':'Auto issue after finalization'}/><Toggle value={cp.publicVerification} onChange={v=>patch(p=>{p.certificates.publicVerification=v})} label={ar?'التحقق العام مفعّل':'Public verification enabled'}/><Toggle value={cp.showScore} onChange={v=>patch(p=>{p.certificates.showScore=v})} label={ar?'إظهار الدرجة':'Show score'}/><Toggle value={cp.showRank} onChange={v=>patch(p=>{p.certificates.showRank=v})} label={ar?'إظهار الترتيب':'Show rank'}/></div><div className="grid sm:grid-cols-2 gap-4"><Control label={ar?'من يستلم':'Issue for'}><TinySelect value={cp.issueFor} onChange={v=>patch(p=>{p.certificates.issueFor=v as any})}><option value="all_participants">{ar?'كل المشاركين':'All participants'}</option><option value="qualified">{ar?'المتأهلون':'Qualified'}</option><option value="winners">{ar?'الفائزون':'Winners'}</option><option value="custom">{ar?'حسب قاعدة المسابقة':'Competition rule'}</option></TinySelect></Control><TextControl label={ar?'عنوان الشهادة':'Certificate title'} value={title} onChange={v=>patch(p=>{if(ar)p.certificates.titleArabic=v;else p.certificates.titleEnglish=v})}/></div><Control label={ar?'نص الاستحقاق':'Award text'}><textarea value={award} onChange={e=>patch(p=>{if(ar)p.certificates.awardTextArabic=e.target.value;else p.certificates.awardTextEnglish=e.target.value})} className="mizan-textarea min-h-28 text-sm resize-none"/></Control><div><div className="flex items-center justify-between"><div><div className="text-xs font-black text-[#606662]">{ar?'التوقيعات':'Signatories'}</div><div className="text-xs text-[color:var(--muted)] mt-1">{ar?'تظهر كمساحات توقيع نظيفة في أسفل الشهادة.':'Rendered as clean signature blocks at the certificate foot.'}</div></div><button type="button" onClick={()=>patch(p=>{p.certificates.signatories=[...(p.certificates.signatories||[]),{name:'',title:''}]})} className="flex items-center gap-1 text-xs font-bold text-[color:var(--emerald)]"><Plus className="w-3.5 h-3.5"/>{ar?'موقّع':'Signatory'}</button></div><div className="divide-y divide-[#e5e3dc] mt-2">{(cp.signatories||[]).map((s,i)=><div key={i} className="py-3 grid grid-cols-[1fr_1fr_auto] gap-2"><input placeholder={ar?'الاسم':'Name'} value={s.name} onChange={e=>patch(p=>{p.certificates.signatories![i].name=e.target.value})} className="mizan-input text-sm"/><input placeholder={ar?'الصفة':'Title'} value={s.title} onChange={e=>patch(p=>{p.certificates.signatories![i].title=e.target.value})} className="mizan-input text-sm"/><button type="button" onClick={()=>patch(p=>{p.certificates.signatories=p.certificates.signatories?.filter((_,x)=>x!==i)})} aria-label={ar?'حذف الموقّع':'Remove signatory'} className="w-11 h-11 rounded-lg hover:bg-[#f2e8e5] text-[#9a5d54] grid place-items-center"><Trash2 className="w-4 h-4"/></button></div>)}</div></div></div><aside className="sticky top-24"><div className="rounded-[26px] border border-[#d8cfbf] bg-[#fffdf8] p-5 sm:p-7 shadow-[0_16px_45px_rgba(66,54,35,.08)] text-center overflow-hidden relative"><div className="absolute inset-x-7 top-4 h-px bg-[#c9b58f]"/><div className="absolute inset-x-7 bottom-4 h-px bg-[#c9b58f]"/><div className="text-[11px] font-black tracking-[.22em] text-[color:var(--amber)]">{ar?'وثيقة رسمية':'OFFICIAL DOCUMENT'}</div>{brand.logoUrl?<img src={brand.logoUrl} alt="" className="w-14 h-14 object-contain mx-auto mt-5"/>:<Award className="w-11 h-11 text-[color:var(--amber)] mx-auto mt-5"/>}<div className="text-[13px] font-bold text-[color:var(--muted)] mt-3">{orgName}</div><div className="text-xs text-[color:var(--muted)] mt-1">{competitionName}</div><h3 className="text-2xl font-black mt-6 text-[#202622]">{title}</h3><div className="mt-5 text-xs text-[color:var(--muted)]">{ar?'تُمنح إلى':'Presented to'}</div><div className="mt-1 text-xl font-black text-[color:var(--emerald)]">{ar?'اسم المتسابق':'Participant Name'}</div><p className="mt-5 mx-auto max-w-md text-xs leading-6 text-[#4e5551]">{award||(ar?'يظهر هنا نص الاستحقاق الذي كتبته للمسابقة.':'Your award text appears here.')}</p>{(cp.showScore||cp.showRank)&&<div className="mt-5 flex justify-center gap-2">{cp.showScore&&<Badge variant="neutral" dot={false}>{ar?'الدرجة 96.5':'Score 96.5'}</Badge>}{cp.showRank&&<Badge variant="emerald" dot={false}>{ar?'المركز الأول':'1st place'}</Badge>}</div>}<div className="mt-8 grid grid-cols-2 gap-5">{(cp.signatories||[]).slice(0,2).map((s,i)=><div key={i} className="border-t border-[#cfc8bb] pt-2 min-h-10"><div className="text-xs font-bold">{s.name||(ar?'اسم الموقّع':'Signatory')}</div><div className="text-[11px] text-[color:var(--muted)]">{s.title||(ar?'الصفة':'Title')}</div></div>)}</div>{cp.publicVerification&&<div className="mt-7 pt-4 border-t border-[#e3ded3] flex items-center justify-between gap-4 text-start"><div><div className="flex items-center gap-1 text-xs font-black text-[color:var(--emerald)]"><ShieldCheck className="w-3.5 h-3.5"/>{ar?'قابلة للتحقق رقميًا':'Digitally verifiable'}</div><div className="text-[11px] text-[color:var(--muted)] mt-1">{ar?'امسح الرمز للتحقق من أصالة الشهادة':'Scan to verify certificate authenticity'}</div></div><div className="bg-white p-1.5 rounded-lg border border-[#e3ded3]"><RealQRCode value={verifyLink} size={54}/></div></div>}</div><div className="mt-2 text-center text-[11px] text-[color:var(--muted)]">{ar?'المعاينة تتحدث فورًا ولا تصدر شهادة حقيقية.':'Live preview only; no certificate is issued from this panel.'}</div></aside></div></div>;
};


const ParticipantsView=({store,ar,query,setQuery,filtered}:{store:Store;ar:boolean;query:string;setQuery:(s:string)=>void;filtered:Store['participants']})=>{
 const {confirm,confirmDialog}=useConfirm(ar);
 const [pass,setPass]=useState<Store['participants'][number]|null>(null);
 const [passBusy,setPassBusy]=useState(false);const [passError,setPassError]=useState('');
 /* الرفض لا رجعة سهلة منه: يُسأل المنظّم ويُحفظ السبب في سجل الطلب، كما يُسأل عن الحذف. */
 const [rejectP,setRejectP]=useState<Store['participants'][number]|null>(null);const [rejectReason,setRejectReason]=useState('');
 const confirmReject=()=>{if(!rejectP)return;store.reviewParticipant(rejectP.id,'rejected',rejectReason.trim());setRejectP(null);setRejectReason('')};
 const [editP,setEditP]=useState<Store['participants'][number]|null>(null);
 const [ef,setEf]=useState({fullNameArabic:'',fullName:'',country:'',categoryId:''});
 const [categoryFilter,setCategoryFilter]=useState('all');
 const [selectedIds,setSelectedIds]=useState<string[]>([]);
 const visible=categoryFilter==='all'?filtered:filtered.filter(p=>p.categoryId===categoryFilter);
 const pendingVisible=visible.filter(p=>p.status==='submitted'||p.status==='under_review');
 const pendingIds=new Set(store.participants.filter(p=>p.competitionId===store.competition.id&&(p.status==='submitted'||p.status==='under_review')).map(p=>p.id));
 const selectedPending=selectedIds.filter(id=>pendingIds.has(id));
 const allVisibleSelected=pendingVisible.length>0&&pendingVisible.every(p=>selectedIds.includes(p.id));
 useEffect(()=>{setSelectedIds(ids=>ids.filter(id=>store.participants.some(p=>p.competitionId===store.competition.id&&p.id===id&&(p.status==='submitted'||p.status==='under_review'))))},[store.participants,store.competition.id]);
 const toggleSelected=(id:string)=>setSelectedIds(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);
 const toggleAllVisible=()=>setSelectedIds(ids=>{const next=new Set(ids);if(allVisibleSelected)pendingVisible.forEach(p=>next.delete(p.id));else pendingVisible.forEach(p=>next.add(p.id));return [...next]});
 const approveSelected=async()=>{const ids=selectedPending;if(!ids.length)return;const label=categoryFilter==='all'?'':bilingualName(store.competition.categories.find(c=>c.id===categoryFilter),ar);if(!(await confirm({
  title:ar?`اعتماد الطلبات المحددة (${ids.length})؟`:`Approve selected applications (${ids.length})?`,
  body:ar?`${label?`الفئة: ${label}. `:''}سيُعتمد فقط ما حددته الآن؛ لن تتأثر الطلبات الأخرى.`:`Only the ${ids.length} selected applications${label?` in ${label}`:''} will be approved; all others stay unchanged.`,
  confirmLabel:ar?'اعتماد المحدد':'Approve selected'})))return;ids.forEach(id=>store.reviewParticipant(id,'approved'));setSelectedIds([])};
 const openEdit=(p:Store['participants'][number])=>{setEf({fullNameArabic:p.fullNameArabic||'',fullName:p.fullName||'',country:p.country||'',categoryId:p.categoryId||''});setEditP(p)};
 const saveEdit=()=>{if(!editP)return;store.updateParticipant(editP.id,{fullNameArabic:ef.fullNameArabic.trim(),fullName:ef.fullName.trim(),country:ef.country.trim(),categoryId:ef.categoryId});setEditP(null)};
 const deleteP=async(p:Store['participants'][number])=>{if(!(await confirm({
  title:ar?'حذف المتسابق؟':'Delete participant?',
  body:ar?`سيُحذف ${ar?p.fullNameArabic:p.fullName} (${isolateCodes(p.code)}) من هذه المسابقة. لا يمكن التراجع. ومن دخل لجنة أو له نتيجة لا يُحذف أصلًا؛ أوقفه بدل ذلك.`:`${p.fullName} (${p.code}) will be removed from this competition. This cannot be undone.`,
  confirmLabel:ar?'حذف':'Delete',tone:'destructive'})))return;const ok=store.removeParticipant(p.id);if(!ok)setPassError(ar?'لا يمكن حذف متسابق دخل لجنة أو له نتيجة. أوقفه بدل حذفه.':'Cannot delete a participant who entered a panel or has a result.')};
 const openPass=async(id:string)=>{setPassBusy(true);setPassError('');const published=await store.republishPublicCompetition();if(!published.ok){setPassError(published.reason);setPassBusy(false);return}let p=await store.ensureParticipantJourneyAccess(id);if(!p&&store.lastJourneyAccessFailure()==='TOKEN_WITHHELD_ON_THIS_DEVICE'){const ok=await confirm({title:ar?'إعادة إصدار البطاقة؟':'Reissue Pass?',body:ar?'رمز الرحلة الأصلي غير متاح على هذا الجهاز. إعادة الإصدار ستبطل QR السابق فورًا. هل تريد إعادة إصدار QR وفتح البطاقة؟':'The original journey token is unavailable on this device. Reissuing will invalidate the previous QR immediately. Reissue and open the pass?',confirmLabel:ar?'إعادة إصدار':'Reissue',tone:'destructive'});if(ok)p=await store.reissueParticipantJourneyAccess(id)}if(p){setPass(p);setPassError(journeyIssueNote(store.lastJourneyAccessFailure(),ar)||journeyIssueNote(store.lastJourneyAccessNotice(),ar))}else setPassError(journeyIssueNote(store.lastJourneyAccessFailure()||'UNKNOWN',ar));setPassBusy(false)};
 const origin=typeof window!=='undefined'?window.location.origin:'';
 const participantUrl=pass?.journeyAccessToken?`${origin}/#journey?comp=${store.competition.id}&key=${encodeURIComponent(pass.journeyAccessToken)}`:'';
 const guardianUrl=pass?.guardianAccessToken?`${origin}/#guardian?comp=${store.competition.id}&key=${encodeURIComponent(pass.guardianAccessToken)}`:'';
 const copy=(value:string)=>{if(value&&navigator.clipboard)void navigator.clipboard.writeText(value)};
 const exportJourneyCards=async()=>{setPassBusy(true);setPassError('');const batch=await store.prepareJourneyAccessBatch();if(!batch.participants.length){setPassError(batch.publicationFailure||(ar?'تعذر نشر بطاقات الرحلة. أعد المحاولة بعد التأكد من الاتصال وصلاحية الحساب.':'Journey passes could not be published. Check the connection and account permissions, then retry.'));setPassBusy(false);return}const q=(v:unknown)=>`"${String(v??'').replaceAll('"','""')}"`;/* الملف يُفتح في Excel أمام موظفين عرب: العناوين بلغتهم، ومعها BOM ليقرأ Excel العربية. */
 const rows=batch.participants.map(p=>[p.code,ar?p.fullNameArabic:p.fullName,p.email||'',p.phone||'',`${origin}/#journey?comp=${store.competition.id}&key=${encodeURIComponent(p.journeyAccessToken||'')}`,`${origin}/#guardian?comp=${store.competition.id}&key=${encodeURIComponent(p.guardianAccessToken||'')}`]);const csv=`\uFEFF${[ar?['كود المتسابق','اسم المتسابق','البريد الإلكتروني','رقم الهاتف','رابط المتسابق الخاص','رابط ولي الأمر الخاص']:['participant_code','participant_name','email','phone','participant_private_link','guardian_private_link'],...rows].map(row=>row.map(q).join(',')).join('\n')}`;const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=ar?`بطاقات-الرحلة-${store.competition.id}.csv`:`mizan-journey-cards-${store.competition.id}.csv`;a.click();URL.revokeObjectURL(url);if(batch.failed.length)setPassError(ar?`تم تصدير البطاقات المنشورة، وتعذر نشر ${batch.failed.length} بطاقة.`:`Published passes were exported; ${batch.failed.length} failed.`);setPassBusy(false)};
 /* أدلّة المسار للنقاط: نتيجة أو شهادة أو تقييمات مقفلة تعني أن التلاوة انتهت ولو تأخّر تحديث الحالة (كما في لوحة المتسابق). */
 const resultIds=new Set(store.results.filter(r=>r.competitionId===store.competition.id).map(r=>r.participantId));
 const certIds=new Set(store.certificates.filter(c=>c.competitionId===store.competition.id).map(c=>c.participantId));
 const lockedCount=new Map<string,number>();for(const x of store.judgeSubmissions||[])if(x.locked)lockedCount.set(x.participantId,(lockedCount.get(x.participantId)||0)+1);
 const renderRow=(p:Store['participants'][number])=>{const cat=store.competition.categories.find(c=>c.id===p.categoryId);const needs=p.status==='submitted'||p.status==='under_review';return <div key={p.id} className={`p-4 sm:px-5 flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 ${selectedIds.includes(p.id)?'bg-[#f5f8f6]':''}`}>{needs?<label className="-m-3 sm:m-0 grid h-11 w-11 sm:h-auto sm:w-auto shrink-0 cursor-pointer place-items-center"><input type="checkbox" checked={selectedIds.includes(p.id)} onChange={()=>toggleSelected(p.id)} aria-label={ar?`اختيار ${p.fullNameArabic||p.code}`:`Select ${p.fullName||p.code}`} className="w-5 h-5 sm:w-4 sm:h-4 accent-[var(--emerald)]"/></label>:<span className="w-5 sm:w-4 shrink-0" aria-hidden/>}<div className="min-w-11 h-11 px-2 sm:px-0 sm:w-11 shrink-0 rounded-xl bg-[var(--emerald-soft)] text-[color:var(--emerald)] grid place-items-center font-black text-xs whitespace-nowrap tabular-nums" dir="ltr">{p.code.replace('A-','')}</div><div className="min-w-0 flex-1"><div className="font-bold text-[15px] sm:text-sm leading-6 sm:leading-5 break-words sm:truncate" title={(ar?p.fullNameArabic:p.fullName)||p.code}>{(ar?p.fullNameArabic:p.fullName)||(ar?p.fullName:p.fullNameArabic)||p.code}</div><div className="text-[13px] text-[color:var(--muted)] mt-1 break-words sm:truncate" title={`${(ar?cat?.nameArabic:cat?.name)||''} · ${localizedCountry(p.country,ar)||'—'}`}>{ar?cat?.nameArabic:cat?.name} · {localizedCountry(p.country,ar)||'—'}</div></div>{/* على الهاتف: الاسم يأخذ السطر الأول كاملًا، والحالة والأدوات تنزل سطرًا ثانيًا. */}<div className="flex w-full sm:w-auto flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-2 sm:gap-4 ps-0 min-[360px]:ps-7 sm:ps-0"><Badge variant={p.status==='in_queue'?'amber':p.status==='tested'||p.status==='certified'?'emerald':'neutral'}>{statusLabel(p.status,ar)}</Badge><JourneyDots status={p.status} stage={deriveJourneyStage({status:p.status,hasResult:resultIds.has(p.id),hasCertificate:certIds.has(p.id),hasLockedScores:(lockedCount.get(p.id)||0)>=Math.max(1,((cat?.ruleSetId?store.competition.ruleSets?.find(r=>r.id===cat.ruleSetId):undefined)||store.competition.ruleSet)?.judgesCountPerPanel??1),inSession:store.activeSession?.participant?.id===p.id&&!store.activeSession.isLocked})} ar={ar}/><div className="flex items-center gap-1 sm:gap-4">{needs?<div className="flex gap-1"><Button size="sm" variant="secondary" onClick={()=>store.reviewParticipant(p.id,'approved')}>{ar?'اعتماد':'Approve'}</Button><Button size="sm" variant="ghost" onClick={()=>{setRejectReason('');setRejectP(p)}}>{ar?'رفض':'Reject'}</Button></div>:<button disabled={passBusy} onClick={()=>void openPass(p.id)} title={ar?'بطاقة رحلة المتسابق وولي الأمر':'Participant and guardian journey passes'} aria-label={ar?'فتح بطاقات الرحلة':'Open journey passes'} className="min-w-11 h-11 px-2 rounded-xl inline-flex items-center justify-center gap-1.5 text-[color:var(--emerald)] hover:bg-[#edf2ef] disabled:opacity-40"><QrCode className="w-5 h-5"/><span className="hidden xl:inline text-xs font-black">{ar?'البطاقة':'Pass'}</span></button>}<button onClick={()=>openEdit(p)} title={ar?'تعديل بيانات المتسابق':'Edit participant'} aria-label={ar?'تعديل بيانات المتسابق':'Edit participant'} className="min-w-11 h-11 px-2 rounded-xl inline-flex items-center justify-center gap-1.5 text-[#59615c] hover:bg-[#efede7]"><Pencil className="w-4 h-4"/><span className="hidden xl:inline text-xs font-black">{ar?'تعديل':'Edit'}</span></button><button onClick={()=>void deleteP(p)} title={ar?'حذف المتسابق':'Delete participant'} aria-label={ar?'حذف المتسابق':'Delete participant'} className={`${needs?'ms-4 sm:ms-6 border-s border-[var(--line)] ps-1 ':''}min-w-11 h-11 px-2 rounded-xl inline-flex items-center justify-center gap-1.5 text-[#94564d] hover:bg-[#f7ece9]`}><Trash2 className="w-4 h-4"/><span className="hidden xl:inline text-xs font-black">{ar?'حذف':'Delete'}</span></button></div></div></div>};
 const statusGroups=(()=>{const m=new Map<string,{key:string;label:string;list:Store['participants']}>();const ordered=[...visible].sort((a,b)=>Number(b.status==='submitted'||b.status==='under_review')-Number(a.status==='submitted'||a.status==='under_review'));for(const p of ordered){const needs=p.status==='submitted'||p.status==='under_review';const key=needs?'needs':p.status;let g=m.get(key);if(!g){g={key,label:needs?(ar?'بانتظار قرارك':'Awaiting your decision'):statusLabel(p.status,ar),list:[]};m.set(key,g)}g.list.push(p)}return [...m.values()]})();
 return <div className="mz-ov space-y-4">{confirmDialog}<div className="mz-ov-a min-w-0 space-y-4"><div className="flex flex-wrap items-end justify-between gap-4"><div><div className="mizan-kicker">{ar?'المتسابقون':'PARTICIPANTS'}</div><h1 className="text-3xl font-black mt-1">{store.participants.filter(p=>p.competitionId===store.competition.id).length}</h1></div><div className="flex flex-wrap items-end gap-2"><Button size="sm" variant="outline" disabled={passBusy||!store.participants.some(p=>p.competitionId===store.competition.id)} onClick={()=>void exportJourneyCards()} icon={<FileUp className="w-4 h-4"/>}>{passBusy?(ar?'جارٍ تجهيز الروابط…':'Preparing…'):(ar?'تصدير بطاقات الرحلة':'Export journey passes')}</Button><Hint className="mb-2.5" ar={ar} text={ar?'بطاقة الرحلة: رابط خاص لكل متسابق ولوليّ أمره يفتح رحلته بلا كلمة مرور. يُرسل للشخص المقصود فقط.':'A journey pass is a private link for each participant and guardian that opens their journey without a password. Share it only with the intended person.'}/><label className="block min-w-40"><span className="mizan-field-label">{ar?'فلتر الفئة':'Category filter'}</span><select value={categoryFilter} onChange={e=>{setCategoryFilter(e.target.value);setSelectedIds([])}} className="mizan-input text-sm"><option value="all">{ar?'كل الفئات':'All categories'}</option>{store.competition.categories.map(c=><option key={c.id} value={c.id}>{bilingualName(c,ar)}</option>)}</select></label><div className="relative w-full sm:w-64"><Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#686e6a]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={ar?'اسم أو كود':'Name or code'} className="mizan-input mizan-input-icon-start text-sm"/></div></div></div>{(()=>{const all=store.participants.filter(p=>p.competitionId===store.competition.id);const n=(...st:string[])=>all.filter(p=>st.includes(p.status)).length;return all.length>0&&<StatStrip items={[{icon:Hourglass,value:n('submitted','under_review'),label:ar?'بانتظار قرارك':'Awaiting you',tone:n('submitted','under_review')?'amber':'grey'},{icon:UserCheck,value:n('approved','checked_in','in_queue','in_session','tested','certified','sealed','published'),label:ar?'مقبولون':'Accepted'},{icon:MapPin,value:n('checked_in','in_queue','in_session'),label:ar?'في القاعة':'In the hall',tone:'blue'},{icon:Award,value:n('tested','certified','sealed','published'),label:ar?'أنهوا':'Finished',tone:'green'}]}/>})()}{/* شريط تدفّق للعرض فقط: الأرقام نفسها وبالتجميع نفسه الذي في الشريط أعلاه. */(()=>{const all=store.participants.filter(p=>p.competitionId===store.competition.id);const n=(...st:string[])=>all.filter(p=>st.includes(p.status)).length;const stages=[{icon:Hourglass,v:n('submitted','under_review'),l:ar?'بانتظار قرارك':'Awaiting you'},{icon:UserCheck,v:n('approved','checked_in','in_queue','in_session','tested','certified','sealed','published'),l:ar?'مقبولون':'Accepted'},{icon:MapPin,v:n('checked_in','in_queue','in_session'),l:ar?'في القاعة':'In the hall'},{icon:Award,v:n('tested','certified','sealed','published'),l:ar?'أنهوا':'Finished'}];return all.length>0&&<ol className="hidden sm:grid grid-cols-4 gap-2.5 px-1" aria-label={ar?'تدفّق المتسابقين':'Participant flow'}>{stages.map((st,i)=><li key={i} className="min-w-0"><div className="flex items-center gap-1.5 text-xs font-bold text-[color:var(--muted)]"><st.icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5}/><span className="tabular-nums text-[#17352D]">{st.v}</span><span className="truncate">{st.l}</span></div><div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#EFEDE7]" aria-hidden><div className="h-full rounded-full bg-[var(--emerald-2)] opacity-60" style={{width:`${Math.round(st.v/all.length*100)}%`}}/></div></li>)}</ol>})()}
{pendingVisible.length>0&&<div className="mizan-surface-soft px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><label className="inline-flex min-h-11 sm:min-h-0 items-center gap-2 text-sm sm:text-xs font-black cursor-pointer select-none"><input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} className="w-5 h-5 sm:w-4 sm:h-4 accent-[var(--emerald)]"/><span>{allVisibleSelected?(ar?'إلغاء اختيار الظاهر':'Clear visible selection'):(ar?`اختيار الكل الظاهر (${pendingVisible.length})`:`Select all visible (${pendingVisible.length})`)}</span></label><div className="flex items-center gap-2"><span className="text-[13px] leading-6 sm:text-xs sm:leading-4 text-[color:var(--muted)]">{ar?'الاعتماد الجماعي يطبق على المحدد فقط ضمن الفلتر الحالي.':'Bulk approval applies only to your selection in the current filter.'}</span><Button size="sm" variant="secondary" disabled={!selectedPending.length} onClick={()=>void approveSelected()}>{ar?`اعتماد المحدد (${selectedPending.length})`:`Approve selected (${selectedPending.length})`}</Button></div></div>}{passError&&<div role="status" className="rounded-xl bg-[#F5EDE2] px-4 py-3 text-xs font-bold text-[#725630]">{passError}</div>}
 </div><div className="mz-ov-b min-w-0"><div className="mizan-surface overflow-hidden"><div className="divide-y divide-[#e5e3dc]">{visible.length?statusGroups.map(g=><details key={g.key} open={g.key==='needs'?true:undefined} className="group"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 bg-[#faf9f5] px-4 sm:px-5 py-2 [&::-webkit-details-marker]:hidden"><span className="inline-flex items-center gap-2 text-sm font-black">{g.label}<span className="rounded-full bg-[var(--emerald-soft)] px-2.5 py-0.5 text-xs font-black tabular-nums text-[color:var(--emerald)]" dir="ltr">{g.list.length}</span></span><ChevronDown className="w-4 h-4 shrink-0 transition group-open:rotate-180" aria-hidden="true"/></summary><div className="divide-y divide-[#e5e3dc]">{g.list.map(renderRow)}</div></details>):<div className="py-14 text-center text-sm text-[color:var(--muted)]">{ar?'لا يوجد متسابقون حقيقيون حتى الآن.':'No real participants yet.'}</div>}</div></div></div>
 <Modal isOpen={!!pass} onClose={()=>setPass(null)} title={ar?'بطاقات الرحلة':'Journey passes'} subtitle={ar?'رابط دخول خاص لكل شخص، بلا كلمة مرور.':'No account or password. Each pass is private to its holder.'} maxWidth="2xl"><div className="grid md:grid-cols-2 gap-4">{[{kind:'participant',title:ar?'المتسابق':'Participant',url:participantUrl,token:pass?.journeyAccessToken},{kind:'guardian',title:ar?'ولي الأمر':'Guardian',url:guardianUrl,token:pass?.guardianAccessToken}].map(x=><div key={x.kind} className="rounded-2xl border border-[#dedbd2] p-5 text-center"><div className="font-black mb-3">{x.title}</div>{x.url&&<div className="flex justify-center"><RealQRCode value={x.url} size={168} label={x.title}/></div>}<div className="mt-4 flex gap-2"><Button size="sm" variant="outline" onClick={()=>copy(x.url)} icon={<Copy className="w-4 h-4"/>}>{ar?'نسخ الرابط':'Copy link'}</Button><Button size="sm" variant="ghost" onClick={()=>copy(x.token||'')}>{ar?'نسخ الرمز':'Copy code'}</Button></div><p className="text-xs text-[#6a6f6b] mt-3 leading-5">{ar?'يُرسل للشخص المقصود فقط. الجهاز سيتذكره بعد أول دخول.':'Share only with the intended person; the device remembers it after first access.'}</p></div>)}</div></Modal>
 <Modal isOpen={!!rejectP} onClose={()=>setRejectP(null)} title={ar?'رفض الطلب؟':'Reject this application?'} subtitle={rejectP?`${(ar?rejectP.fullNameArabic:rejectP.fullName)||rejectP.code} · ${rejectP.code}`:undefined} maxWidth="md"><div className="space-y-3"><div className="flex items-start gap-2.5 rounded-xl bg-[#F5EDE2] px-3.5 py-3 text-xs font-bold leading-6 text-[#725630]"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/>{ar?'يُغلق الطلب ويصل المتسابق إشعار الرفض. السبب يُحفظ في سجل الطلب.':'The application closes and the participant is notified. The reason is kept in the application record.'}</div><div className="flex flex-wrap gap-1.5">{(ar?['بيانات ناقصة','خارج الشروط','طلب مكرّر']:['Incomplete data','Outside the rules','Duplicate']).map(r=><button key={r} type="button" onClick={()=>setRejectReason(r)} className={`min-h-10 rounded-full border px-3 text-xs font-black transition ${rejectReason===r?'border-[color:var(--emerald)] bg-[var(--emerald-soft)] text-[color:var(--emerald)]':'border-[#dedbd2] bg-white text-[#636965] hover:bg-[var(--canvas)]'}`}>{r}</button>)}</div><label className="block"><span className="mizan-field-label">{ar?'السبب (اختياري)':'Reason (optional)'}</span><textarea value={rejectReason} onChange={e=>setRejectReason(e.target.value)} className="mizan-textarea min-h-24 text-sm resize-none"/></label><div className="flex justify-end gap-2 pt-1"><Button variant="ghost" onClick={()=>setRejectP(null)}>{ar?'تراجع':'Cancel'}</Button><Button variant="danger" onClick={confirmReject}>{ar?'رفض الطلب':'Reject'}</Button></div></div></Modal>
 <Modal isOpen={!!editP} onClose={()=>setEditP(null)} title={ar?'تعديل بيانات المتسابق':'Edit participant'} subtitle={editP?.code}><div className="space-y-3"><label className="block"><span className="mizan-field-label">{ar?'الاسم بالعربية':'Arabic name'}</span><input className="mizan-input" lang="ar" data-mizan-kind="arabic" value={ef.fullNameArabic} onChange={e=>setEf({...ef,fullNameArabic:e.target.value})}/></label><label className="block"><span className="mizan-field-label">{ar?'الاسم بالإنجليزية':'English name'}</span><input className="mizan-input" lang="en" data-mizan-kind="latin" dir="ltr" value={ef.fullName} onChange={e=>setEf({...ef,fullName:e.target.value})}/></label><div className="grid sm:grid-cols-2 gap-3"><label className="block"><span className="mizan-field-label">{ar?'الدولة':'Country'}</span><input className="mizan-input" value={ef.country} onChange={e=>setEf({...ef,country:e.target.value})}/></label><label className="block"><span className="mizan-field-label">{ar?'الفئة':'Category'}</span><select className="mizan-input" value={ef.categoryId} onChange={e=>setEf({...ef,categoryId:e.target.value})}>{store.competition.categories.map(c=><option key={c.id} value={c.id}>{bilingualName(c,ar)}</option>)}</select></label></div><div className="flex justify-end gap-2 pt-1"><Button variant="ghost" onClick={()=>setEditP(null)}>{ar?'تراجع':'Cancel'}</Button><Button disabled={!ef.fullNameArabic.trim()&&!ef.fullName.trim()} onClick={saveEdit}>{ar?'حفظ':'Save'}</Button></div></div></Modal>
 </div>;
};


const committeeAutoStatus=(c:Store['committees'][number],requiredJudges:number):'ready'|'testing'|'paused'|'offline'=>{if(c.status==='paused')return 'paused';if(c.devicesConnected<=0&&!c.audioInputOk)return 'offline';if(!c.audioInputOk||c.devicesConnected<=0||c.judgeIds.length<Math.max(1,requiredJudges)||!c.headJudgeId)return 'testing';return 'ready'};
const committeeStatusLabel=(status:'ready'|'testing'|'paused'|'offline',ar:boolean)=>status==='ready'?(ar?'جاهزة':'Ready'):status==='testing'?(ar?'جارٍ التحقق':'Checking'):status==='paused'?(ar?'متوقفة مؤقتًا':'Paused'):(ar?'غير متصلة':'Offline');
const fallbackSpecialtyLabel=(id:string,ar:boolean)=>({memorization:ar?'الحفظ':'Memorization',tajweed:ar?'التجويد':'Tajweed',performance:ar?'الأداء':'Performance',waqf_ibtida:ar?'الوقف والابتداء':'Waqf/Ibtida',all:ar?'شامل':'All criteria'} as Record<string,string>)[id]||id;
const judgeSpecialtyOptions=(criteria:{id:string;name:string;nameArabic:string;assignedJudgeType?:string}[],ar:boolean)=>[{id:'all',label:fallbackSpecialtyLabel('all',ar)},...Array.from(new Map(criteria.map(c=>[c.assignedJudgeType&&c.assignedJudgeType!=='all'?c.assignedJudgeType:c.id,{id:c.assignedJudgeType&&c.assignedJudgeType!=='all'?c.assignedJudgeType:c.id,label:ar?(c.nameArabic||fallbackSpecialtyLabel(c.id,true)):(c.name||fallbackSpecialtyLabel(c.id,false))}])).values()).filter(x=>x.id&&x.id!=='all')];

const OperationsView=({mode,store,ar,sim,simCount,setSimCount,attention,focus}:{mode:'operations'|'judging';store:Store;ar:boolean;sim:any;simCount:number;setSimCount:(n:number)=>void;attention:AttentionItem[];focus?:Focus})=>{
 const {confirm,confirmDialog}=useConfirm(ar);
 const open=(surface:string)=>window.dispatchEvent(new CustomEvent('mizan:open-venue',{detail:surface}));
 const active=!['draft','configured','completed','archived'].includes(store.competition.status);
 const competitionId=store.competition.id;
 const scopedParticipants=store.participants.filter(p=>p.competitionId===competitionId);
 const scopedCommittees=store.committees.filter(c=>c.competitionId===competitionId);
 const scopedResults=store.results.filter(r=>r.competitionId===competitionId);
 const scopedJudges=store.judges.filter(j=>!j.competitionId||j.competitionId===competitionId);
 const hasParticipants=scopedParticipants.length>0, hasPanels=scopedCommittees.length>0, hasResults=scopedResults.length>0;
 /*
  * تبويب «الفريق والصلاحيات» داخل شاشة التحكيم.
  *
  * رسائل اللجان كانت تقول «أضف المحكّمين من إدارة الفريق» و«امنح صلاحية رئيس التحكيم» ولا تدلّ
  * على موضع ذلك: طريقٌ مسدود لمن لا يعرف. الصلاحيات نفسها كانت تُدار من شاشة الجهة وحدها،
  * فصار لها هنا بابٌ بجوار اللجان، لمن يملك صلاحية الدعوة فقط (نفس شرط شاشة الجهة).
  */
 const canManageTeam=can(store.currentUser.role,'identity.invite')||can(store.currentUser.role,'identity.approve');
 const [judgingTab,setJudgingTab]=useState<'panels'|'team'>(()=>focus?.tab==='team'&&canManageTeam?'team':'panels');
 useEffect(()=>{if(focus?.tab==='team'&&canManageTeam)setJudgingTab('team')},[focus?.n]);
 const openTeam=canManageTeam?()=>setJudgingTab('team'):undefined;
 const [committeeMessage,setCommitteeMessage]=useState('');
 const [arrivalNote,setArrivalNote]=useState('');
 const specialtyOptions=useMemo(()=>judgeSpecialtyOptions(store.competition.ruleSet.criteria,ar),[store.competition.ruleSet.criteria,ar]);
 const toggleJudge=(committeeId:string,judgeId:string)=>{const c=scopedCommittees.find(x=>x.id===committeeId);if(!c)return;const current=new Set(c.judgeIds);if(current.has(judgeId)){if(c.headJudgeId===judgeId){setCommitteeMessage(ar?'غيّر رئيس اللجنة أولًا قبل إزالة هذا المحكم.':'Change the panel chair before removing this judge.');return;}current.delete(judgeId);setCommitteeMessage('');}else{const judge=scopedJudges.find(j=>j.id===judgeId||j.userId===judgeId);const others=scopedCommittees.filter(x=>x.id!==committeeId&&(x.judgeIds.includes(judgeId)||(judge&&x.judgeIds.includes(judge.userId))));if(others.length){const name=judge?(ar?judge.nameArabic:judge.name):'';const where=others.map(x=>ar?x.nameArabic:x.name).join('، ');setCommitteeMessage(ar?`تنبيه: ${name} مُسند أيضًا إلى (${where}). مسموح، لكن اختصاصاته في كل لجنة مستقلة.`:`Note: ${name} also sits on (${where}). Allowed — specialties are independent per panel.`);}else setCommitteeMessage('');current.add(judgeId);}store.updateCommittee(committeeId,{judgeIds:[...current]});};
 // Specialties are scoped to the panel, not the shared judge profile: the same judge can be
 // "شامل" on one committee and "تجويد" on another without the two panels overwriting each other.
 const toggleJudgeSpecialty=(committeeId:string,judgeId:string,specialty:string)=>store.updateCommitteeJudgeSpecialty(committeeId,judgeId,specialty);
 const committeeSpecs=(c:Store['committees'][number],j:Store['judges'][number]):Set<string>=>{const key=c.judgeIds.includes(j.id)?j.id:(c.judgeIds.includes(j.userId)?j.userId:j.id);const scoped=c.judgeSpecialties?.[key];const list=(scoped&&scoped.length)?scoped:(j.specialties?.length?j.specialties:[j.specialty||'all']);return new Set(list.filter(Boolean));};
 // A judge sitting on more than one panel is allowed (different panels, different scope) — we only warn.
 const judgeCommitteeCount=(j:Store['judges'][number])=>scopedCommittees.filter(c=>c.judgeIds.includes(j.id)||c.judgeIds.includes(j.userId)).length;
 const headEligible=(j:Store['judges'][number])=>store.roleGrants.some(g=>g.id===j.identityGrantId&&g.role==='head_judge'&&g.status==='ACTIVE')||j.title==='رئيس لجنة';
 const toggleCategory=(committeeId:string,categoryId:string)=>{const c=scopedCommittees.find(x=>x.id===committeeId);if(!c)return;const ids=new Set(c.assignedCategories);ids.has(categoryId)?ids.delete(categoryId):ids.add(categoryId);store.updateCommittee(committeeId,{assignedCategories:[...ids]});};
 const setHead=(committeeId:string,judgeId:string)=>{const c=scopedCommittees.find(x=>x.id===committeeId);if(!c)return;const members=new Set(c.judgeIds);if(judgeId)members.add(judgeId);store.updateCommittee(committeeId,{headJudgeId:judgeId,judgeIds:[...members]});};
 const removePanel=async(committeeId:string)=>{if(!(await confirm({
  title:ar?'حذف اللجنة؟':'Delete panel?',
  body:ar?'اللجنة الفارغة تُحذف. وإن كان لها سجل تحكيم فلن يُحذف تاريخها: يحفظها النظام ويوقفها بدل ذلك.':'An empty panel is deleted. A panel with judging history is preserved and paused instead, so its record is never lost.',
  confirmLabel:ar?'حذف':'Delete',tone:'destructive'})))return;const out=store.removeCommittee(committeeId);setCommitteeMessage(out.ok?(ar?'تم حذف اللجنة الفارغة.':'Empty panel deleted.'):(out.mode==='paused_due_to_history'?(ar?'للجنة سجل تشغيلي؛ تم إيقافها مع حفظ التاريخ بدل حذفه.':'The panel has history, so it was preserved and paused.'):(ar?'تعذر العثور على اللجنة.':'Panel not found.')));};
 return <div className="space-y-5" data-operation-mode={mode}>{confirmDialog}{(store.continuityIncidents.some(x=>x.status!=='RESOLVED')||store.sessionRecoveries.some(x=>x.status==='PROPOSED'&&x.decision==='FULL_RETEST_LAST_RESORT'))&&<ContinuityRecovery/>}
 {/*
     ما يظهر في كل وضع صار قرار المكوّن لا قرار مُحدِّدٍ في ملف الأنماط يعدّ الأقسام بترتيبها.
     ذاك العدّ كان يخفي «القسم الأول» في وضع التحكيم، ثم انتقلت الأقسام غير المشتركة إلى شرطٍ
     في الشيفرة فصار قسم اللجان هو الأول — فاختفت شاشة التحكيم كلّها: عنوانٌ بلا لجان ولا زرّ
     إنشاء. القاعدة الآن: لا يُخفى ما يُعرض بالأنماط، ولا يُعرض إلا ما يُبنى.
   */}
 {mode==='operations'
  ? <div className="flex items-center gap-3"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[var(--emerald)] text-white"><RadioTower className="h-8 w-8"/></span><h1 className="text-2xl sm:text-3xl font-black">{ar?'يوم المسابقة':'Event day'}</h1></div>
  : <div className="flex justify-end mz-judging-new"><Button size="sm" variant="outline" style={{display:judgingTab==='panels'?undefined:'none'}} onClick={()=>store.addCommittee()} disabled={['completed','archived'].includes(store.competition.status)} icon={<Plus className="w-4 h-4"/>}>{ar?'لجنة جديدة':'New panel'}</Button></div>}
 {mode==='judging'&&<div className="space-y-3">
   {canManageTeam&&<div role="tablist" aria-label={ar?'اللجان والفريق':'Panels and team'} className="mizan-tabs"><button type="button" role="tab" aria-selected={judgingTab==='panels'} onClick={()=>setJudgingTab('panels')} className={`mizan-tab ${judgingTab==='panels'?'is-active':''}`}><Gavel className="w-4 h-4"/>{ar?'اللجان':'Panels'}</button><button type="button" role="tab" aria-selected={judgingTab==='team'} onClick={()=>setJudgingTab('team')} className={`mizan-tab ${judgingTab==='team'?'is-active':''}`}><UserCog className="w-4 h-4"/>{ar?'الفريق والصلاحيات':'Team & access'}</button></div>}
   {judgingTab==='panels'&&(()=>{const cats=store.competition.categories||[];const covered=cats.filter(cat=>scopedCommittees.some(c=>c.status!=='offline'&&c.assignedCategories.includes(cat.id))).length;const ready=scopedCommittees.filter(c=>committeeAutoStatus(c,store.competition.ruleSet.judgesCountPerPanel)==='ready').length;
    return <StatStrip items={[{icon:Gavel,value:scopedCommittees.length,label:ar?'لجنة':'Panels'},{icon:UserCheck,value:scopedJudges.length,label:ar?'محكّم':'Judges',tone:'blue'},{icon:BookMarked,value:cats.length?<Ratio value={covered} of={cats.length}/>:'—',label:ar?'فئة لها لجنة':'Categories covered',tone:cats.length&&covered<cats.length?'amber':'green'},{icon:Check,value:ready,label:ar?'لجنة جاهزة':'Panels ready',tone:ready?'green':'grey'}]}/>})()}
  </div>}
 {(!active||!hasParticipants||!hasPanels)&&<div className="rounded-2xl border border-[#d8c7a7] bg-[#fffaf0] px-4 py-3"><div className="flex items-center gap-2 text-xs font-black text-[#604724]"><Info className="h-4 w-4"/>{ar?'لماذا بعض الأدوات غير مفعّلة؟':'Why are some tools inactive?'}</div><ul className="mt-2 space-y-1 text-xs leading-5 text-[#6b5b45]">{!active&&<li>{ar?'• افتح المسابقة أولًا من «نظرة عامة ← فتح المسابقة»؛ الأدوات التشغيلية لا تعمل قبل الفتح.':'• Open the competition first; operational tools stay off until then.'}</li>}{active&&!hasParticipants&&<li>{ar?'• لا يوجد متسابقون حقيقيون بعد — بوابة الحضور وشاشة الانتظار تحتاج متسابقين.':'• No real participants yet — check-in and waiting board need participants.'}</li>}{active&&!hasPanels&&<li>{ar?'• لا توجد لجان بعد — أنشئ لجنة لتفعيل خريطة القاعة ومختبر التحكيم.':'• No panels yet — create a panel to enable the hall map and judging lab.'}</li>}</ul></div>}
 {mode==='operations'&&<section><div className="mb-2 flex items-center gap-2 text-xs font-black text-[#4f5752]">{ar?'الاستقبال والقاعة':'RECEPTION & HALL'}<MapPin className="h-4 w-4 text-[color:var(--emerald-2)]"/></div><div className="grid sm:grid-cols-2 gap-3">
  <ToolTile ar={ar} icon={Fingerprint} title={ar?'بوابة الحضور':'Check-in gate'} hint={ar?'يسجّل وصول المتسابقين':'Registers arrivals'} reason={!active?(ar?'بعد فتح المسابقة':'After opening'):(ar?'يحتاج متسابقين':'Needs participants')} disabled={!active||!hasParticipants} onClick={()=>open('kiosk')}/>
  <ToolTile ar={ar} icon={MonitorX} title={ar?'شاشة الانتظار':'Waiting board'} hint={ar?'أكواد الأدوار في القاعة':'Queue codes for the hall'} reason={!active?(ar?'بعد فتح المسابقة':'After opening'):(ar?'يحتاج متسابقين':'Needs participants')} disabled={!active||!hasParticipants} onClick={()=>open('waitingBoard')}/>
  <ToolTile ar={ar} icon={MonitorDot} title={ar?'شاشة اللجنة':'Committee display'} hint={ar?'المتسابق الحالي والتالي':'Current and next participant'} reason={!active?(ar?'بعد فتح المسابقة':'After opening'):(ar?'أنشئ لجنة أولًا':'Create a panel first')} disabled={!active||!hasPanels} onClick={()=>open('committeeBoard')}/>
  <ToolTile ar={ar} icon={MapPin} title={ar?'خريطة القاعة':'Hall map'} hint={ar?'تشغيل اللجان ومتابعتها':'Run and watch the panels'} reason={!active?(ar?'بعد فتح المسابقة':'After opening'):(ar?'أنشئ لجنة أولًا':'Create a panel first')} disabled={!active||!hasPanels} onClick={()=>open('hallMap')}/>
 </div></section>}
 {/* «القاعة من فوق»: الإسقاط نفسه الذي تقرؤه شاشة الانتظار — أعدادٌ ورموز لجان فقط. */}
 {mode==='operations'&&store.committees.some(c=>c.competitionId===store.competition.id)&&(()=>{const board=buildDisplayBoard({competitionId:store.competition.id,competitionName:store.competition.name,competitionNameArabic:store.competition.nameArabic,participants:store.participants,committees:store.committees,categories:store.competition.categories||[],fallbackSessionMinutes:store.competition.ruleSet?.questionDurationMinutes,elapsedSecondsByCommittee:store.activeSession.committee?{[store.activeSession.committee.id]:store.sessionElapsedSeconds()}:undefined,nextDepth:HALL_NEXT_DEPTH,ar,now:new Date()});return <HallFromAbove ar={ar} committees={board.committees} unassignedWaiting={board.unassignedWaiting}/>})()}
 {/* «مختبر ذكاء التحكيم» و«البث والتغطية» لم يعودا بابين هنا. كل ما كان خلفهما انتقل إلى
     موضعه من العمل: تكافؤ القرعة في قسم السحب أعلاه، رادار المتشابهات عند رئيس التحكيم،
     نزاهة اللجان عند المدقق، شرح الوقف في استوديو تدرّب المتسابق، ومتابعة الكلمة على
     سطح المصحف الرسمي أمام المحكّم. */}
 {mode==='operations'&&<section><div className="mb-2 flex items-center gap-2 text-xs font-black text-[#4f5752]">{ar?'الحفل والنتائج':'CEREMONY & RESULTS'}<Award className="h-4 w-4 text-[color:var(--emerald-2)]"/></div><div className="grid sm:grid-cols-2 gap-3"><ToolTile ar={ar} icon={Award} title={ar?'وضع الحفل':'Ceremony mode'} hint={ar?'عرض النتائج المعتمدة':'Shows approved results'} reason={!active?(ar?'بعد فتح المسابقة':'After opening'):(ar?'يحتاج نتائج':'Needs results')} disabled={!active||!hasResults} onClick={()=>open('ceremony')}/><div className="mizan-surface p-4"><BadgeCheck className="w-5 h-5 text-[color:var(--emerald)]"/><div className="font-black text-sm mt-3">{ar?'التحقق من الشهادات':'Certificate verification'}</div><div className="text-[13px] text-[color:var(--muted)] mt-1 leading-5">{ar?'خدمة عامة، مكانها الصفحة العامة للمسابقة.':'Public service on the competition page.'}</div><button onClick={()=>{window.location.hash='#verify'}} className="mt-3 text-xs font-black text-[color:var(--emerald)] underline">{ar?'فتح الخدمة العامة':'Open public verifier'}</button></div></div></section>}
 {mode==='judging'&&judgingTab==='team'&&canManageTeam&&<section className="mizan-surface p-5 sm:p-6"><IdentityGovernance competitionId={store.competition.id}/></section>}
 {mode==='judging'&&<section className="mizan-surface p-5 sm:p-6" hidden={judgingTab!=='panels'}><div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4"><div><div className="mizan-kicker">{ar?'لجان التحكيم':'JUDGING PANELS'}</div><h2 className="text-xl font-black mt-1">{ar?'الرئيس والمحكمون والفئات':'Chair, judges and category scope'}</h2></div><div className="rounded-2xl bg-[var(--emerald-soft)] px-4 py-3 text-[13px] font-bold text-[color:var(--emerald)] shrink-0">{ar?`${arPlural(scopedCommittees.length,AR_NOUNS.committee)} · ${arPlural(scopedJudges.length,AR_NOUNS.judge)}`:`${scopedCommittees.length} panels · ${scopedJudges.length} judges`}</div></div><CategoryCoverageNote store={store} ar={ar}/>{committeeMessage&&<div role="status" className="mt-4 rounded-xl bg-[#f3f1eb] px-4 py-3 text-xs font-bold text-[#515955]">{committeeMessage}</div>}<div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-4 mt-5">{scopedCommittees.map(c=>{const auto=committeeAutoStatus(c,store.competition.ruleSet.judgesCountPerPanel);const known=c.judgeIds.filter(id=>store.judges.some(j=>j.id===id||j.userId===id)).length;return <details key={c.id} className="group min-w-0 self-start"><summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl border border-[#e2e0d9] bg-[var(--surface)] px-4 py-2 [&::-webkit-details-marker]:hidden"><span className="inline-flex flex-wrap items-center gap-2"><Badge variant={auto==='offline'?'rose':auto==='testing'?'blue':auto==='paused'?'amber':'emerald'}>{c.code}</Badge><Badge variant="neutral">{committeeStatusLabel(auto,ar)}</Badge><span className="inline-flex items-center gap-1 text-xs font-black text-[color:var(--muted)]" dir="ltr"><UserCheck className="w-3.5 h-3.5" aria-hidden="true"/>{known}</span></span><ChevronDown className="w-4 h-4 shrink-0 transition group-open:rotate-180" aria-hidden="true"/></summary><div className="mt-3"><PanelCard key={c.id} c={c} store={store} ar={ar} specialtyOptions={specialtyOptions} toggleJudge={toggleJudge} toggleJudgeSpecialty={toggleJudgeSpecialty} committeeSpecs={committeeSpecs} judgeCommitteeCount={judgeCommitteeCount} headEligible={headEligible} toggleCategory={toggleCategory} setHead={setHead} removePanel={removePanel} openTeam={openTeam}/></div></details>})}{!scopedCommittees.length&&<div className="md:col-span-2 2xl:col-span-3 rounded-2xl border border-dashed border-[#d9d6cd] p-8 text-center text-xs text-[color:var(--muted)]">{ar?'لا توجد لجان. أنشئ لجنة ثم عيّن رئيسها وأعضاءها وفئاتها من هنا.':'No panels yet.'}</div>}</div></section>}
 {mode==='operations'&&store.committees.length>0&&<div className="grid xl:grid-cols-1 gap-4 [&>*]:min-w-0"><div className="mizan-surface p-5"><div className="flex items-center justify-between mb-5"><div><div className="mizan-kicker">{ar?'محاكاة السعة':'CAPACITY SIMULATION'}</div><h2 className="font-extrabold mt-1">{ar?'اختبر السعة على بياناتك الحالية':'Test capacity from current data'}</h2></div>{/* الزرّ كان يتوسّط ارتفاع حقلٍ فوقه تسمية، فيقف على سطرٍ لا يقف عليه جاره. الصفّ الآن
                   يستوي على قاعدةٍ واحدة، والزرّ بارتفاع الحقل نفسه — فيُقرأ العنصران سطرًا واحدًا. */}
                <div className="flex flex-wrap items-end gap-2"><label className="block"><span className="mizan-field-label">{ar?'عدد المحاكاة':'Runs'}</span><input type="number" min={1} max={40} value={simCount} onChange={e=>setSimCount(Number(e.target.value))} className="mizan-input w-20 text-center text-sm font-bold"/></label><Button size="sm" variant="outline" className="min-h-[var(--mizan-control-h)]" onClick={()=>{const out=store.optimizeArrivalSlots();setArrivalNote(ar?`وُزِّعت مواعيد الوصول على ${arPlural(out.scheduled, AR_NOUNS.participant, true)} — ${out.perWave} في كل موجة، ومتوسط الجلسة ${arPlural(out.averageSessionMinutes, AR_NOUNS.minute)}. وصلهم الإشعار.`:`${out.scheduled} arrivals scheduled — ${out.perWave} per wave, ${out.averageSessionMinutes} min average. Participants notified.`)}}>{ar?'تحسين الوصول':'Optimize arrivals'}</Button></div></div><div className="grid grid-cols-3 gap-3"><MiniMetric value={sim.projectedFinishTime} label={ar?'انتهاء':'Finish'}/><MiniMetric value={`${sim.averageWaitMinutes}${ar?' د':'m'}`} label={ar?'انتظار':'Wait'}/><MiniMetric value={`${sim.maxWaitMinutes}${ar?' د':'m'}`} label={ar?'أقصى':'Max'}/></div><div className="mt-4 rounded-xl bg-[var(--emerald-soft)] p-3 text-xs font-semibold text-[color:var(--emerald)]">{ar?sim.optimizationAdviceArabic:sim.optimizationAdviceEnglish}</div>{arrivalNote&&<div role="status" className="mt-2 rounded-xl bg-[#f3f1eb] px-3 py-2.5 text-[13px] font-bold text-[#4f5752]">{arrivalNote}</div>}</div><AttentionBoard items={attention.filter(x=>x.kind!=='setup')} ar={ar} title={ar?'أثناء التشغيل':'During operation'} hint={ar?'أعطالٌ وحالات مراجعة وقعت أثناء التشغيل ولم تُغلق بعد. ما لا يظهر هنا يسير وحده.':'Faults and review cases raised during operation and not yet closed.'}/></div>}
 </div>;
};

/*
 * تغطية الفئات.
 *
 * إسناد الفئة إلى لجنة قرارُ تشغيلٍ لا تفصيلُ عرض: فئةٌ بلا لجنة تعني أن كل من سجّل فيها
 * سيصل يوم المسابقة فيدخل الطابور بلا إسناد — ويُكتشف النقص عند الباب لا قبله بأسبوع.
 * ولجنةٌ بلا فئة لا يصلها أحد، فتقف فارغةً بينما غيرها يزدحم.
 *
 * فالسطر هنا يقول النقص بالاسم قبل اليوم، ويشتدّ حين يكون التوزيع «حسب الفئة» — إذ لا
 * لجنةَ احتياطية تلتقط من سقط: الفئة بلا لجنة تعني متسابقًا بلا لجنة، حتمًا.
 */
const CategoryCoverageNote=({store,ar}:{store:Store;ar:boolean})=>{
 const cats=store.competition.categories||[];
 const panels=store.committees.filter(c=>c.competitionId===store.competition.id);
 if(!cats.length||!panels.length)return null;
 const byCategory=getCompetitionPolicy(store.competition).operations.distributionMode==='BY_CATEGORY';
 const uncovered=cats.filter(cat=>!panels.some(c=>c.status!=='offline'&&c.assignedCategories.includes(cat.id)));
 const emptyPanels=panels.filter(c=>!c.assignedCategories.length);
 if(!uncovered.length&&!emptyPanels.length)
  return <div className="mt-4 flex items-center gap-2 text-[13px] font-bold text-[color:var(--emerald-2)]"><Check className="w-3.5 h-3.5 shrink-0"/>{ar?'كل فئة لها لجنة تستقبلها، وكل لجنة لها فئة.':'Every category has a panel, and every panel has a category.'}</div>;
 return <div className="mt-4 rounded-2xl border border-[#E2D6BE] bg-[#F3EFE6] px-4 py-3">
  <div className="flex items-start gap-2.5">
   <AlertTriangle className="w-4 h-4 text-[#8b6837] shrink-0 mt-0.5"/>
   <div className="space-y-1.5 text-[13px] leading-6 text-[#6b5b45] font-bold">
    {!!uncovered.length&&<div>{ar?`لا لجنة تستقبل: ${uncovered.map(x=>x.nameArabic||x.name).join('، ')}.`:`No panel receives: ${uncovered.map(x=>x.name||x.nameArabic).join(', ')}.`}{byCategory?(ar?' والتوزيع «حسب الفئة»، فمن سجّل فيها يدخل الطابور بلا لجنة.':' Routing is by category, so anyone registered there queues unrouted.'):''}</div>}
    {!!emptyPanels.length&&<div>{ar?`لجان بلا فئة مُسندة: ${emptyPanels.map(x=>x.code).join('، ')} — لن يصلها أحد.`:`Panels with no category: ${emptyPanels.map(x=>x.code).join(', ')} — nobody will reach them.`}</div>}
    <div className="text-xs font-semibold">{ar?'الإسناد من تبويب «الفئات» داخل بطاقة اللجنة.':'Assign from the Categories tab inside each panel card.'}</div>
   </div>
  </div>
 </div>;
};

/* بطاقة اللجنة كانت تكدّس الأعضاء والفئات والمقاييس في عمود واحد طويل داخل شبكة عمودين.
   التبويب الداخلي «المحكمون / الفئات» يبقي هوية اللجنة ورئاستها ظاهرة دائمًا، ويجعل
   القوائم الكثيفة (قائمة كل محكمي الجهة ورقائق الاختصاصات) تظهر عند طلبها فقط. */
const PanelCard=({c,store,ar,specialtyOptions,toggleJudge,toggleJudgeSpecialty,committeeSpecs,judgeCommitteeCount,headEligible,toggleCategory,setHead,removePanel,openTeam}:{c:Store['committees'][number];store:Store;ar:boolean;specialtyOptions:{id:string;label:string}[];toggleJudge:(committeeId:string,judgeId:string)=>void;toggleJudgeSpecialty:(committeeId:string,judgeId:string,specialty:string)=>void;committeeSpecs:(c:Store['committees'][number],j:Store['judges'][number])=>Set<string>;judgeCommitteeCount:(j:Store['judges'][number])=>number;headEligible:(j:Store['judges'][number])=>boolean;toggleCategory:(committeeId:string,categoryId:string)=>void;setHead:(committeeId:string,judgeId:string)=>void;removePanel:(committeeId:string)=>Promise<void>;openTeam?:()=>void})=>{
 const auto=committeeAutoStatus(c,store.competition.ruleSet.judgesCountPerPanel);
 const assignedParticipants=store.participants.filter(p=>p.competitionId===c.competitionId&&p.assignedCommitteeId===c.id).length;
 const eligibleParticipants=store.participants.filter(p=>p.competitionId===c.competitionId&&c.assignedCategories.includes(p.categoryId)).length;
 const required=store.competition.ruleSet.judgesCountPerPanel;
 /* لجنةٌ بمحكّمٍ واحد لا رئيس فيها ولا مرؤوس: هو الحَكَم وهو الرئيس حكمًا. إظهار قائمة
    «رئيس اللجنة» هنا سؤالٌ بلا معنى، واشتراط صلاحية «رئيس تحكيم» عليه يعطّل لجنةً مكتملة.
    فتختفي القائمة، ويُثبَّت هو رئيسًا بلا طلبٍ من أحد. */
 const members=store.judges.filter(j=>c.judgeIds.includes(j.id)||c.judgeIds.includes(j.userId));
 /*
  * العدّاد يعدّ من يُعرَف، لا ما في القائمة.
  *
  * كانت البطاقة تقول «٢ من ١ محكَّمًا» وتحتها «لا يوجد محكمون بعد» — والاثنان صادقان:
  * العدّاد يقرأ `judgeIds` واللائحة تقرأ `judges`. فإن حُذف محكّم أو لم يُزامَن تخويلُه
  * بقيت هويته في اللجنة بلا صاحب، فيظنّ المنظّم لجنته مكتملة وهي فارغة يوم المسابقة.
  * فصار العدّ على من يُعرَف فعلًا، وتُقال الهويات المعلّقة صراحةً مع زرّ ينظّفها.
  */
 const danglingJudgeIds=c.judgeIds.filter(id=>!store.judges.some(j=>j.id===id||j.userId===id));
 const soloJudge=members.length===1?members[0]:undefined;
 useEffect(()=>{if(soloJudge&&c.headJudgeId!==soloJudge.id)setHead(c.id,soloJudge.id)},[soloJudge?.id,c.headJudgeId]);
 const [panelTab,setPanelTab]=useState<'judges'|'categories'>('judges');
 return <article className="rounded-3xl border border-[#e2e0d9] bg-[var(--surface)] p-5 min-w-0 h-full flex flex-col">
  <div className="flex items-start justify-between gap-3">
   <div className="flex flex-wrap items-center gap-2"><Badge variant={auto==='offline'?'rose':auto==='testing'?'blue':auto==='paused'?'amber':'emerald'}>{c.code}</Badge><span className="text-xs font-black text-[color:var(--muted)]">{ar?'حالة اللجنة — تلقائية':'Panel status — automatic'}</span><Badge variant="neutral">{committeeStatusLabel(auto,ar)}</Badge></div>
   <button type="button" onClick={()=>void removePanel(c.id)} className="w-11 h-11 shrink-0 rounded-xl border border-[#ead9d5] text-[#94564d] grid place-items-center hover:bg-[#f7ece9]" title={ar?'حذف اللجنة':'Delete panel'} aria-label={ar?'حذف اللجنة':'Delete panel'}><Trash2 className="w-4 h-4"/></button>
  </div>
  <input value={(ar?c.nameArabic:c.name)||''} onChange={e=>store.updateCommittee(c.id,ar?{nameArabic:e.target.value}:{name:e.target.value})} placeholder={ar?'اسم اللجنة':'Panel name'} aria-label={ar?'اسم اللجنة':'Panel name'} className="w-full bg-transparent border-0 p-0 font-black text-lg mt-3 outline-none"/>
  {/* «هذه اللجنة لفئة كذا» تُقرأ من وجه البطاقة لا من خلف تبويب: هي ما يحدّد من يصلها. */}
  <div className="mt-2 flex flex-wrap items-center gap-1.5">
   {c.assignedCategories.length
    ? c.assignedCategories.map(id=>{const cat=store.competition.categories.find(x=>x.id===id);return cat?<span key={id} className="rounded-full bg-[var(--emerald-soft)] text-[color:var(--emerald)] px-2.5 py-1 text-xs font-black">{ar?cat.nameArabic:cat.name}</span>:null})
    : <button type="button" onClick={()=>setPanelTab('categories')} className="rounded-full bg-[#F5EDE2] text-[#725630] px-2.5 py-1 text-xs font-black underline">{ar?'لم تُسند فئة — أسنِدها الآن':'No category — assign one'}</button>}
  </div>
  <div className={`grid gap-3 mt-4 ${soloJudge?'':'sm:grid-cols-2'}`}>
   {soloJudge?<div className="rounded-2xl border border-[#d7e1dc] bg-[#F7FAF8] px-4 py-3 flex items-center gap-2.5"><BadgeCheck className="w-4 h-4 text-[color:var(--emerald-2)] shrink-0"/><div className="min-w-0"><div className="text-xs font-black text-[color:var(--emerald)] break-words sm:truncate">{ar?soloJudge.nameArabic:soloJudge.name}</div><div className="text-xs text-[#5d6b64] mt-0.5">{ar?'محكّم واحد في هذه اللجنة — فهو رئيسها حكمًا.':'A single judge on this panel — chair by default.'}</div></div></div>:
   <label className="block"><span className="text-xs font-black text-[color:var(--muted)]">{ar?'رئيس اللجنة':'Panel chair'}</span><select value={c.headJudgeId||''} onChange={e=>setHead(c.id,e.target.value)} className="mizan-input mt-2"><option value="">{ar?'اختر رئيس اللجنة':'Choose chair'}</option>{store.judges.filter(j=>headEligible(j)||c.headJudgeId===j.id||c.headJudgeId===j.userId).map(j=><option key={j.id} value={j.id}>{ar?j.nameArabic:j.name}{headEligible(j)?'':(ar?' — بلا صلاحية رئاسة':' — no chair role')}</option>)}</select>{!store.judges.some(j=>headEligible(j))&&<p className="mt-1.5 text-[11px] leading-5 text-[#94724a]">{ar?'لا أحد بصلاحية «رئيس تحكيم» بعد.':'No one holds the “Head Judge” role yet.'}{openTeam&&<button type="button" onClick={openTeam} className="ms-1.5 inline-flex min-h-10 items-center gap-1 rounded-lg bg-[#F5EDE2] px-2.5 text-[11px] font-black text-[#725630] underline"><UserCog className="h-3.5 w-3.5"/>{ar?'امنحها من الفريق':'Grant it in Team'}</button>}</p>}</label>}
   <label className="block"><span className="text-xs font-black text-[color:var(--muted)]">{ar?'متوسط الجلسة (دقيقة)':'Avg session (min)'}</span><div className="relative mt-2"><Clock3 className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[#6a6f6c] pointer-events-none"/><input type="number" min={1} step="0.5" value={c.averageSessionMinutes} onChange={e=>store.updateCommittee(c.id,{averageSessionMinutes:Math.max(1,Number(e.target.value)||1)})} className="mizan-input mizan-input-icon-start"/></div></label>
  </div>
  <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs font-black">
   <span className={`rounded-full px-2.5 py-1 ${members.length>=required?'bg-[var(--emerald-soft)] text-[color:var(--emerald)]':'bg-[#F5EDE2] text-[#725630]'}`}>{ar?`${members.length} من ${required} محكمًا`:`${members.length}/${required} judges`}</span>
   <span className="rounded-full bg-[#f1efe9] px-2.5 py-1 text-[#5d645f]">{ar?`${assignedParticipants} موزعون فعليًا`:`${assignedParticipants} assigned`}</span>
   <span className="rounded-full bg-[#f1efe9] px-2.5 py-1 text-[#5d645f]">{ar?`${eligibleParticipants} ضمن الفئات`:`${eligibleParticipants} in scope`}</span>
  </div>
  <div role="tablist" aria-label={ar?'محتوى اللجنة':'Panel content'} className="mt-4 mizan-tabs mizan-tabs-sm">
   <button type="button" role="tab" aria-selected={panelTab==='judges'} onClick={()=>setPanelTab('judges')} title={ar?'أعضاء اللجنة':'Panel members'} aria-label={ar?'أعضاء اللجنة':'Panel members'} className={`mizan-tab !px-3 ${panelTab==='judges'?'is-active':''}`}><UsersRound className="w-4 h-4"/><span>{members.length}</span></button>
   <button type="button" role="tab" aria-selected={panelTab==='categories'} onClick={()=>setPanelTab('categories')} title={ar?'الفئات المسندة':'Assigned categories'} aria-label={ar?'الفئات المسندة':'Assigned categories'} className={`mizan-tab !px-3 ${panelTab==='categories'?'is-active':''}`}><BookMarked className="w-4 h-4"/><span>{c.assignedCategories.length}</span></button>
  </div>
  {panelTab==='judges'&&<div className="mt-3">
   <div className="text-xs font-black text-[color:var(--muted)]">{ar?'أعضاء اللجنة واختصاصاتهم':'Panel judges and specialties'}</div>
   <PanelConstellation judges={store.judges} isSelected={j=>c.judgeIds.includes(j.id)||c.judgeIds.includes(j.userId||'')} headId={c.headJudgeId} ar={ar}/>
   <div className="mt-3 grid grid-flow-row-dense gap-1.5 sm:grid-cols-2 max-h-64 overflow-auto">{store.judges.map(j=>{const selected=c.judgeIds.includes(j.id)||c.judgeIds.includes(j.userId);const isHead=c.headJudgeId===j.id||c.headJudgeId===j.userId;const activeSpecs=committeeSpecs(c,j);const panels=judgeCommitteeCount(j);return <div key={j.id} className={`rounded-2xl border px-2.5 py-2 transition ${selected?'border-[#b9ccc3] bg-[#F2F7F4] sm:col-span-2':'border-[#e4e2db] bg-white'}`}><label className="mizan-panel-chip relative flex min-h-10 cursor-pointer items-center gap-2.5"><input type="checkbox" checked={selected} onChange={()=>toggleJudge(c.id,j.id)} className="mizan-chip-input"/><span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-black transition ${selected?'bg-[var(--emerald)] text-white':'bg-[#f1efe9] text-[#5f6561]'} ${isHead?'ring-2 ring-[#B98B4E] ring-offset-1':''}`}>{(((ar?j.nameArabic:j.name)||'').trim().charAt(0))||'·'}</span><span className="min-w-0"><span className="block text-xs font-black break-words sm:truncate">{ar?j.nameArabic:j.name}</span><span className="block text-[11px] text-[#6a706c] mt-0.5">{soloJudge?(ar?'محكّم ورئيس اللجنة':'Judge & chair'):isHead?(ar?'رئيس اللجنة':'Chair'):(ar?'محكم':'Judge')}{selected&&panels>1?(ar?` · في ${arPlural(panels,AR_NOUNS.committee)}`:` · in ${panels} panels`):''}</span></span></label>{selected&&<div className="mt-2 flex flex-wrap gap-1.5">{specialtyOptions.map(opt=><button key={opt.id} type="button" onClick={()=>toggleJudgeSpecialty(c.id,j.id,opt.id)} className={`min-h-11 sm:min-h-10 rounded-full border px-3 sm:px-2.5 text-[11px] font-black transition ${activeSpecs.has(opt.id)?'border-[color:var(--emerald)] bg-[var(--emerald-soft)] text-[color:var(--emerald)]':'border-[#dedbd2] bg-white text-[#636965]'}`}>{opt.label}</button>)}</div>}</div>})}{!store.judges.length&&<div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5EDE2] p-3 text-xs font-bold text-[#725630]"><span className="inline-flex items-center gap-2"><UserCog className="h-4 w-4"/>{ar?'لا محكّمين بعد.':'No judges yet.'}</span>{openTeam&&<button type="button" onClick={openTeam} className="min-h-10 rounded-lg bg-white px-3 text-xs font-black text-[color:var(--emerald)] underline">{ar?'أضفهم من الفريق والصلاحيات':'Add them in Team & access'}</button>}</div>}{!!danglingJudgeIds.length&&<div className="sm:col-span-2 rounded-xl bg-[var(--danger-soft)] p-3 text-[13px] font-bold leading-5 text-[#8a473f]">{ar?`في هذه اللجنة ${danglingJudgeIds.length} هوية محكّم لم يعد لها صاحب — حُذف أو لم يُزامَن تخويله. اللجنة تبدو مكتملة وهي ليست كذلك.`:`${danglingJudgeIds.length} judge identities on this panel no longer resolve to a person.`}<button type="button" onClick={()=>store.updateCommittee(c.id,{judgeIds:c.judgeIds.filter(id=>!danglingJudgeIds.includes(id)),headJudgeId:danglingJudgeIds.includes(c.headJudgeId||'')?undefined:c.headJudgeId})} className="mt-2 block rounded-lg bg-white px-3 py-1.5 text-xs font-black text-[#8a473f] underline">{ar?'أزل الهويات المعلّقة':'Remove dangling identities'}</button></div>}</div>
  </div>}
  {panelTab==='categories'&&<div className="mt-3">
   <div className="text-xs font-black text-[color:var(--muted)]">{ar?'الفئات المسندة لهذه اللجنة':'Assigned categories'}</div>
   <div className="mt-2 flex flex-wrap gap-2">{store.competition.categories.map(cat=>{const selected=c.assignedCategories.includes(cat.id);return <label key={cat.id} className={`mizan-consent rounded-full border px-3 py-2 ${selected?'border-[#b9ccc3] bg-[var(--emerald-soft)] text-[color:var(--emerald)]':'border-[#e0ded7] bg-white text-[#5e6561]'}`}><input type="checkbox" checked={selected} onChange={()=>toggleCategory(c.id,cat.id)} className="w-4 h-4 accent-[var(--emerald)]"/><span className="text-xs font-black">{ar?cat.nameArabic:cat.name}</span></label>})}</div>
   <div className="mt-3 text-xs leading-5 text-[#6a706c]">{ar?'المتسابق يُوجّه فقط إلى لجنة تشمل فئته ولا يوجد فيها تعارض صريح مع أحد المحكمين.':'Participants route only to panels covering their category and without hard judge conflicts.'}</div>
  </div>}
 </article>;
};

/* وثائق النتائج ونوافذ الختم والنشر في ملفّين مستقلّين — انظر رأسَي الملفّين. */
import { CertificateModal, ResultsSheetModal, previewCertificate, type SheetKind } from './ResultsDocuments';
import { buildFinalReport } from '../../lib/final-report';
import { PublishDialog, SealDialog, dualSealActive } from './ResultsDialogs';
import type { Certificate } from '../../types';
import { isolateCodes } from '../design-system/BidiText';
import { arPlural, AR_NOUNS } from '../../lib/arabic-plural';
const ResultsView=({store,ar}:{store:Store;ar:boolean})=>{const policy=getCompetitionPolicy(store.competition);
 const competitionId=store.competition.id;
 const results=store.results.filter(r=>r.competitionId===competitionId);
 const appeals=store.appeals.filter(a=>a.competitionId===competitionId);
 const certificates=store.certificates.filter(c=>c.competitionId===competitionId);
 /*
  * الوصول السريع في شاشةٍ فيها مئتا نتيجة.
  *
  * كانت القائمة تُعرض كاملةً مرتّبةً بالترتيب وحده، فمن أراد نتيجة متسابقٍ بعينه — وهو
  * أكثر ما يُطلب في هذه الشاشة يوم الإعلان — مرّر بعينه حتى يجده. وحالةُ النتيجة نفسها
  * (محسوبة · معتمدة · مختومة) هي ما يُدار من هنا، ولم يكن يمكن حصرُ الشاشة عليها.
  *
  * البحث بالاسم أو رقم المتسابق أو الدولة، والفلاتر بالفئة وبحالة النتيجة، ويُقال دائمًا
  * كم صفًّا يُعرض من كم — فلا يظنّ أحدٌ أن ما يراه هو كل النتائج.
  */
 const [query,setQuery]=useState('');
 const [categoryFilter,setCategoryFilter]=useState('');
 const [statusFilter,setStatusFilter]=useState('');
 /* الختم قد يُرفض لسبب لا يعرفه من ضغط الزر — فيُقال، ولا يُترك الزر يبتلع الرفض. */
 const [sealNote,setSealNote]=useState('');
 /* الختم إجراء لا رجعة فيه ويستغرق رحلة إلى الخادم: بلا حارس انشغال يبقى الزر قابلًا للضغط
    مرتين طوال الرحلة، وبلا جملة عند الرفض يبدو الضغط كأنه لم يقع. */
 const [sealBusy,setSealBusy]=useState(false);
 const sealNow=async()=>{setSealBusy(true);setSealNote('');try{const out=await store.sealResults();setSealNote(sealFailureLabel(out as {sealed?:boolean;reason?:string;message?:string},ar))}finally{setSealBusy(false)}};
 /* كل زرٍّ هنا يفتح ما سيقع قبل أن يقع: نافذة الختم، ونافذة النشر، والكشف كما سيُطبع،
    والشهادة نفسها. كانت تعمل في صمت، فلا يرى من ضغطها في العرض أيَّ أثر. */
 const [sheet,setSheet]=useState<SheetKind|null>(null);
 const [sealOpen,setSealOpen]=useState(false);
 const [publishOpen,setPublishOpen]=useState(false);
 const [certView,setCertView]=useState<{cert:Certificate;preview:boolean;note?:string}|null>(null);
 const dual=dualSealActive(store);
 const sealApprovalsCount=new Set(store.sealApprovals.map(a=>a.actorId)).size;
 /* التقرير الختامي يُبنى عند فتحه فقط: لا حساب على كل رسم للشاشة. */
 const finalReport=useMemo(()=>sheet==='final'?buildFinalReport({competition:store.competition,participants:store.participants,results:store.results,appeals:store.appeals,incidents:store.incidents,committees:store.committees,certificates:store.certificates,arabic:ar}):undefined,[sheet,store.competition,store.participants,store.results,store.appeals,store.incidents,store.committees,store.certificates,ar]);
 const sheetInput={competition:store.competition,organization:store.organization,results,ar,generatedBy:(ar?store.currentUser.nameArabic:store.currentUser.name)||store.currentUser.name,finalReport};
 const openCertificate=async(resultId:string)=>{
  const r=results.find(x=>x.id===resultId);if(!r)return;
  const existing=certificates.find(c=>c.participantId===r.participantId&&c.revocationState!=='REVOKED');
  if(existing){setCertView({cert:existing,preview:false});return;}
  let issued:Certificate|null=null;
  try{issued=(await store.generateCertificate(r.id)) as Certificate|null}catch{issued=null}
  if(issued){setCertView({cert:issued,preview:false});return;}
  setCertView({cert:previewCertificate(r,store.competition,store.organization),preview:true,note:ar?'لم تُصدر شهادةٌ لهذه النتيجة: سياسة الشهادات في هذه المسابقة لا تشملها أو أنها معطّلة. هذه معاينة لما ستكون عليه.':'No certificate was issued under this competition’s certificate policy. This is a preview.'});
 };
 /*
  * كشفُ النتائج يُنزَّل ملفًّا، لا يُنسخ من الشاشة باليد.
  *
  * المنطق كلّه في `results-report` وحدةً نقيّة مُختبَرة (الترتيب، التعادل، الإجماليات،
  * اقتباسُ الخانات، بادئة BOM). وهذه الدالة تصل بينها وبين المتصفّح فقط — فلا يُختبر
  * حسابُ نتيجةٍ رسمية عبر الشاشة.
  */
 const downloadResults=(kind:'participants'|'categories')=>{
  const input={competition:store.competition,results,categories:store.competition.categories};
  const csv=kind==='participants'?participantResultsCsv(input,{arabic:ar}):categoryResultsCsv(input,{arabic:ar});
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=resultsFileName(store.competition,kind,ar);a.click();URL.revokeObjectURL(url);
 };
 const needle=query.trim().toLowerCase();
 const visibleResults=[...results]
  .filter(r=>!categoryFilter||r.categoryId===categoryFilter)
  .filter(r=>!statusFilter||r.status===statusFilter)
  .filter(r=>!needle||searchMatches(`${r.participantName} ${r.participantNameArabic} ${r.participantCode} ${r.country}`,needle))
  .sort((a,b)=>a.rank-b.rank);
 const renderResult=(r:typeof visibleResults[number])=>{const medal=r.rank===1?'bg-[#E8CB93] text-[#5b4214]':r.rank===2?'bg-[#e3e5e4] text-[#3f4642]':r.rank===3?'bg-[#ecd3bd] text-[#6b4524]':'bg-[#f1efe9] text-[color:var(--emerald)]';const final=r.status==='sealed'||r.status==='published';const hasCert=certificates.some(c=>c.participantId===r.participantId);return <div key={r.id} className="px-4 py-3.5 sm:px-5 flex items-center gap-3 sm:gap-4 hover:bg-[#fbfaf6]">
 <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-xl font-black tabular-nums ${medal}`}>{r.rank||'—'}</span>
 <div className="min-w-0 flex-1"><div className="font-black text-base text-[#17352D] break-words sm:truncate">{ar?r.participantNameArabic:r.participantName}</div><div className="text-[13px] sm:text-sm leading-5 text-[color:var(--muted)] mt-0.5 break-words sm:truncate">{(ar?(r.categoryNameArabic||r.categoryName):r.categoryName)||(ar?'فئة محذوفة':'Removed category')} · {localizedCountry(r.country,ar)}</div></div>
 <div className="shrink-0 text-xl font-black tabular-nums text-[#17352D]">{r.finalScore.toFixed(2)}</div>
 <span className="hidden sm:inline-flex"><Badge variant={final?'emerald':'neutral'}>{uiToken(r.status,ar)}</Badge></span>
 <button disabled={!final} onClick={()=>void openCertificate(r.id)} title={hasCert?(ar?'عرض الشهادة':'View certificate'):(ar?'إصدار الشهادة وعرضها':'Issue and view certificate')} aria-label={ar?'الشهادة':'Certificate'} className={`w-11 h-11 shrink-0 rounded-xl grid place-items-center disabled:opacity-25 ${hasCert?'bg-[var(--emerald-soft)] text-[color:var(--emerald)]':'text-[#59615c] hover:bg-[#efede7]'}`}><Award className="w-5 h-5"/></button></div>};
 const resultGroups=(()=>{const m=new Map<string,{key:string;label:string;list:typeof visibleResults}>();for(const r of visibleResults){const key=r.categoryId||'';let g=m.get(key);if(!g){g={key,label:(ar?(r.categoryNameArabic||r.categoryName):r.categoryName)||(ar?'فئة محذوفة':'Removed category'),list:[]};m.set(key,g)}g.list.push(r)}return [...m.values()]})();
 const pending=appeals.filter(a=>a.status==='submitted'||a.status==='under_review').length; const allSealed=results.length>0&&results.every(r=>r.status==='sealed'||r.status==='published');return <div className="space-y-4">
 {/* المركز الموقوف على تعادل يُعرض هنا قبل الختم: ختمُ نتيجةٍ ومركزُها لم يُفصل فيه يُخرج
     شهادةً ناقصة، والفصلُ بعد الختم أصعب. */}
 <TieDecisionPanel ar={ar}/><div className="flex items-center gap-3"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[var(--emerald)] text-white"><Award className="h-8 w-8"/></span><div><h1 className="text-2xl sm:text-3xl font-black">{ar?'النتائج':'Results'}</h1><p className="text-xs font-bold text-[#636965] mt-1">{uiToken(policy.results.visibility,ar)}</p></div></div>
 {/*
  * خطوتان كبيرتان لا خمسة أزرار متساوية: «١ اختم» ثم «٢ انشر»، ولكلٍّ شريطُ تقدّمٍ يقول
  * كم نتيجةً بلغت خطوته. من يفتح الشاشة يرى أين هو وما الزرُّ التالي دون أن يقرأ شيئًا.
  * والكشوف والطباعة مجموعةٌ واحدة ثانوية تحتهما.
  */}
 {(()=>{const total=results.length;const sealedN=results.filter(r=>r.status==='sealed'||r.status==='published').length;const publishedN=results.filter(r=>r.status==='published').length;const allPublished=total>0&&publishedN===total;
  const Step=({n,title,done,count,active,children,hint}:{n:number;title:string;done:boolean;count:number;active:boolean;children:React.ReactNode;hint?:string})=><div data-step={n} className={`dna-surface p-5 sm:p-6 min-w-0 transition ${active&&!done?'ring-1 ring-[var(--emerald)]':''}`}>
   <div className="flex items-center gap-3"><DnaRing value={count} max={total||1} size={48} tone={done?'accent':active?'accent':'neutral'} label={done?<Check className="h-5 w-5"/>:undefined} ariaLabel={title}/><div className="min-w-0"><div className="flex items-center gap-2 text-xl font-black mizan-title">{title}{hint&&<Hint ar={ar} text={hint}/>}</div><div className="text-sm font-medium mizan-muted mt-0.5 tabular-nums">{ar?`${count} من ${total}`:`${count} of ${total}`}</div></div></div>
   <div className="sr-only" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count} aria-label={title}/>
   <div className="mt-5">{children}</div>
  </div>;
  return <div className="space-y-4">{(()=>{
   /* مراحل النتيجة الخمس من ResultRecord.status نفسه. حالة المسابقة = أقل النتائج تقدّمًا (مجموع صارم:
      لا تُعدّ مرحلةٌ منجزة حتى تبلغها كل نتيجة)، وتُكتب العبارة تحت الشريط حين تتفاوت النتائج. ثابتٌ بلا حركة: شاشة ختم. */
   const STAGES=['calculated','quality_checked','approved','sealed','published'] as const;
   const labels=ar?['حُسبت','فُحصت الجودة','اعتُمدت','خُتمت','نُشرت']:['Calculated','Quality checked','Approved','Sealed','Published'];
   const ranks=results.map(r=>Math.max(0,STAGES.indexOf(r.status as typeof STAGES[number])));
   const lowest=ranks.length?Math.min(...ranks):-1; const highest=ranks.length?Math.max(...ranks):-1;
   return <><DnaStepper className="!mb-1" size="sm" ariaLabel={ar?'مراحل النتائج':'Results stages'} stateText={ar?undefined:{done:'done',current:'current',pending:'upcoming',returned:'returned',blocked:'blocked'}} steps={STAGES.map((k,i)=>({key:k,label:labels[i],state:i<=lowest?'done' as const:i===lowest+1&&lowest>=0?'current' as const:'pending' as const}))}/>
   {lowest!==highest&&<p className="mb-3 mt-3 text-xs font-bold mizan-muted">{ar?`المرحلة تُقاس بأقل النتائج تقدّمًا (${arPlural(results.length, AR_NOUNS.result)}).`:`Stage reflects the least advanced result (${results.length} results).`}</p>}</>;})()}<div className="grid gap-4 md:grid-cols-2">
   <Step n={1} title={ar?'ختم النتائج':'Seal results'} hint={ar?'الختم يقفل النتائج: لا تعديل صامت بعده، ويُسجَّل كل شيء في سجل التدقيق.':'Sealing locks the results: no silent edits afterwards, and everything is audited.'} done={allSealed} count={sealedN} active={!allSealed}>
    <Button size="lg" className="w-full min-h-14 text-lg" variant={allSealed?'outline':undefined} disabled={sealBusy||!total} onClick={()=>setSealOpen(true)} icon={<LockKeyhole className="w-5 h-5"/>}>{sealBusy?(ar?'جارٍ الختم…':'Sealing…'):allSealed?(ar?'مختومة':'Sealed'):dual?<>{ar?'اعتماد الختم ':'Seal approval '}<Ratio value={sealApprovalsCount} of={2}/></>:(ar?'ختم':'Seal')}</Button>
    {!total&&<p className="mt-3 flex items-center gap-2 text-xs font-bold text-[#7a5a2f]"><Info className="h-3.5 w-3.5 shrink-0"/>{ar?'لا نتائج بعد — يُفعَّل بعد أول تحكيم.':'No results yet — enabled after the first judging.'}</p>}
   </Step>
   <Step n={2} title={ar?'نشر النتائج':'Publish results'} hint={ar?'النشر يُظهر النتائج للمتسابقين وأولياء الأمور حسب سياسة الإظهار.':'Publishing shows results to participants and guardians per the visibility policy.'} done={allPublished} count={publishedN} active={allSealed&&!allPublished}>
    <Button size="lg" className="w-full min-h-14 text-lg" variant={allSealed&&!allPublished?undefined:'outline'} disabled={!total} onClick={()=>setPublishOpen(true)} icon={<Share2 className="w-5 h-5"/>}>{allPublished?(ar?'منشورة':'Published'):(ar?'نشر':'Publish')}</Button>
    {!total&&<p className="mt-3 flex items-center gap-2 text-xs font-bold text-[#7a5a2f]"><Info className="h-3.5 w-3.5 shrink-0"/>{ar?'لا نتائج بعد — يُفعَّل بعد الختم.':'No results yet — enabled after sealing.'}</p>}
   </Step>
  </div></div>})()}
 {sealNote&&<div role="status" className="rounded-xl bg-[#F5EDE2] text-[#7a5a2f] p-3 text-sm font-bold leading-6">{sealNote}</div>}{pending>0&&<div className="rounded-xl bg-[var(--amber-soft)] text-[#725630] p-3 text-sm font-bold">{ar?`${pending} اعتراضات تحتاج حسمًا قبل الإغلاق`:`${pending} appeals require resolution before closure`}</div>}
 {/* الكشوف والطباعة: مجموعةٌ واحدة. على الهاتف شبكة عمودين حتى لا يفيض الصفّ عن الشاشة. */}
 <div className="mizan-surface p-4 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center"><div className="flex items-center gap-2 text-sm font-black text-[#3f4642] shrink-0"><FileUp className="w-5 h-5 text-[color:var(--emerald-2)]"/>{ar?'الكشوف والطباعة':'Sheets & print'}</div>
  <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:ms-auto"><Button variant="outline" disabled={!results.length} onClick={()=>setSheet('participants')}>{ar?'كشف المتسابقين':'Participant sheet'}</Button><Button variant="outline" disabled={!results.length} onClick={()=>setSheet('categories')}>{ar?'كشف الفئات':'Category sheet'}</Button><Button variant="outline" className="no-print col-span-2 sm:col-span-1" disabled={!results.length} onClick={()=>setSheet('official')}>{ar?'طباعة / PDF':'Print / PDF'}</Button><Button variant="outline" className="no-print col-span-2 sm:col-span-1" onClick={()=>setSheet('final')}>{ar?'التقرير الختامي':'Final report'}</Button></div></div>
 <div data-mizan-print className="mizan-surface overflow-hidden"><div className="flex flex-col gap-3 border-b border-[#e5e3dc] p-4 sm:flex-row sm:items-center sm:px-5">
 <div className="relative flex-1 min-w-0"><Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--muted)]"/><input aria-label={ar?'بحث في النتائج':'Search results'} value={query} onChange={e=>setQuery(e.target.value)} className="mizan-input mizan-input-icon-start text-base" placeholder={ar?'ابحث بالاسم أو الرقم':'Search name or code'}/></div>
 <div className="grid grid-cols-2 gap-2 min-w-0 sm:flex"><select aria-label={ar?'تصفية بالفئة':'Filter by category'} value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} className="mizan-input min-w-0 w-full sm:flex-1 sm:!w-auto text-sm"><option value="">{ar?'كل الفئات':'All categories'}</option>{store.competition.categories.map(c=><option key={c.id} value={c.id}>{ar?c.nameArabic:c.name}</option>)}</select>
 <select aria-label={ar?'تصفية بحالة النتيجة':'Filter by result status'} value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="mizan-input min-w-0 w-full sm:flex-1 sm:!w-auto text-sm"><option value="">{ar?'كل الحالات':'All statuses'}</option>{['calculated','quality_checked','approved','sealed','published'].map(v=><option key={v} value={v}>{uiToken(v,ar)}</option>)}</select></div>
 {(query||categoryFilter||statusFilter)&&<button type="button" onClick={()=>{setQuery('');setCategoryFilter('');setStatusFilter('')}} className="min-h-11 shrink-0 rounded-xl border border-[#e0ded7] px-3 text-sm font-black text-[#59615c]">{ar?'مسح':'Clear'}</button>}
</div>
{(query||categoryFilter||statusFilter)&&<div className="border-b border-[#e5e3dc] bg-[#fbfaf6] px-5 py-2 text-sm font-bold text-[color:var(--muted)]">{ar?`يُعرض ${visibleResults.length} من ${arPlural(results.length, AR_NOUNS.result, true)}`:`Showing ${visibleResults.length} of ${results.length}`}</div>}
<div className="divide-y divide-[#ece9e1]">{resultGroups.map(g=><details key={g.key} open={(query||categoryFilter||statusFilter)?true:undefined} className="group"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 bg-[#faf9f5] px-4 sm:px-5 py-2 [&::-webkit-details-marker]:hidden"><span className="inline-flex items-center gap-2 text-sm font-black">{g.label}<span className="rounded-full bg-[var(--emerald-soft)] px-2.5 py-0.5 text-xs font-black tabular-nums text-[color:var(--emerald)]" dir="ltr">{g.list.length}</span></span><ChevronDown className="w-4 h-4 shrink-0 transition group-open:rotate-180" aria-hidden="true"/></summary><div className="divide-y divide-[#ece9e1]">{g.list.map(renderResult)}</div></details>)}{!visibleResults.length&&<div className="p-10 text-center text-sm text-[#666d68]">{results.length?(ar?'لا توجد نتيجة مطابقة لهذه التصفية.':'No result matches this filter.'):(ar?'لا توجد نتائج بعد.':'No results yet.')}</div>}</div></div><div className="text-xs text-[color:var(--muted)]">{certificates.length} {ar?'شهادة':'certificates'} · {store.auditLogs.filter(a=>a.competitionId===competitionId).length} {ar?'حدث تدقيق':'audit events'}</div>
 <ResultsSheetModal kind={sheet} input={sheetInput} onClose={()=>setSheet(null)}/>
 <SealDialog open={sealOpen} store={store} ar={ar} onClose={()=>setSealOpen(false)}/>
 <PublishDialog open={publishOpen} store={store} ar={ar} onClose={()=>setPublishOpen(false)} onSeal={()=>{setPublishOpen(false);setSealOpen(true)}}/>
 <CertificateModal cert={certView?.cert||null} preview={certView?.preview} note={certView?.note} showScore={policy.certificates.showScore} title={ar?policy.certificates.titleArabic:policy.certificates.titleEnglish} ar={ar} onClose={()=>setCertView(null)}/>
</div>};

/* نوع الحقل كان يُطبع بمعرّفه البرمجي (text/email/select) تحت تسمية عربية. */
const fieldTypeLabel=(t:string,ar:boolean)=>ar?(({text:'نص',textarea:'نص طويل',email:'بريد إلكتروني',phone:'رقم هاتف',tel:'رقم هاتف',date:'تاريخ',number:'رقم',select:'اختيار من قائمة',checkbox:'خانة اختيار',file:'ملف',country:'دولة'} as Record<string,string>)[t]||'نص'):t;
const RegistrationFieldRow=({f,ar,onVisible,onRequired}:{f:RegistrationFieldDefinition;ar:boolean;onVisible:(v:boolean)=>void;onRequired:(v:boolean)=>void})=><div className="py-3 grid grid-cols-[1fr_auto] items-center gap-3"><div><div className="text-sm font-bold">{ar?f.labelArabic:f.labelEnglish}</div><div className="text-[13px] text-[#666b67]">{fieldTypeLabel(f.type,ar)}</div></div><div className="flex gap-1"><Chip active={f.visible} onClick={()=>onVisible(!f.visible)}>{f.visible?(ar?'ظاهر':'Visible'):(ar?'مخفي':'Hidden')}</Chip><Chip active={f.required} amber onClick={()=>onRequired(!f.required)}>{f.required?(ar?'إلزامي':'Required'):(ar?'اختياري':'Optional')}</Chip></div></div>;
const Toggle=({value,onChange,label}:{value:boolean;onChange:(v:boolean)=>void;label:string})=><button type="button" onClick={()=>onChange(!value)} className="w-full flex items-center justify-between gap-4 py-3 text-start border-b border-[#e7e5de] last:border-0"><span className="text-sm font-semibold text-[#303733]">{label}</span><span className={`relative w-10 h-6 rounded-full transition ${value?'bg-[var(--emerald)]':'bg-[#d6d4cd]'}`}><span className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition ${value?'end-1':'end-5'}`}/></span></button>;
const Chip=({active=false,amber=false,onClick,children}:{active?:boolean;amber?:boolean;onClick:()=>void;children:React.ReactNode})=><button type="button" onClick={onClick} className={`px-2.5 py-1.5 rounded-lg text-[13px] font-bold ${active?(amber?'bg-[var(--amber-soft)] text-[#7d5e34]':'bg-[var(--emerald-soft)] text-[color:var(--emerald)]'):'bg-[#efede7] text-[#777]'}`}>{children}</button>;
const NavButton=({active,onClick,icon:Icon,label}:{active:boolean;onClick:()=>void;icon:React.ComponentType<{className?:string}>;label:string})=><button onClick={onClick} className={`mz-el-nav ${active?'is-active':''} w-full min-h-12 flex items-center gap-3 px-3.5 py-3 rounded-xl text-[15px] font-bold transition ${active?'bg-[var(--emerald)] text-white':'text-[#626a65] hover:bg-[#efede7] hover:text-[#303733]'}`}><Icon className="w-5 h-5 shrink-0"/><span>{label}</span></button>;
const TinySelect=({value,onChange,children}:{value:string;onChange:(v:string)=>void;children:React.ReactNode})=><select value={value} onChange={e=>onChange(e.target.value)} className="mizan-input text-sm font-semibold text-[#303733]">{children}</select>;
/* الوصف تحت العنوان صار خلف أيقونة (i): النص كما هو، ويُفتح بطلب المستخدم. */
const SectionTitle=({title,subtitle,top}:{title:string;subtitle:string;top?:boolean})=>{const ar=useAppStore().language==='ar';const H=top?'h1':'h2';return <div><H className="flex items-center gap-2 text-xl font-black text-[#202622]">{title}{subtitle&&<Hint ar={ar} text={subtitle}/>}</H></div>};
const Control=({label,children,hint}:{label:string;children:React.ReactNode;hint?:React.ReactNode})=><label className="block"><span className="mb-2 flex flex-wrap items-center gap-1.5 text-xs font-black text-[#686f6a]">{label}{hint}</span>{children}</label>;
/*
 * المنطقة الزمنية تُختار باسمها («الكويت (GMT+3)») والمخزَّن معرّفها كما كان. ومنطقةٌ ليست في
 * القائمة تُكتب بمعرّفها من «منطقة أخرى» فلا يضيع ما كان ممكنًا بالكتابة الحرّة.
 */
const TimezoneControl=({ar,value,onChange}:{ar:boolean;value:string;onChange:(v:string)=>void})=>{
 const listed=TIMEZONES.some(z=>z[0]===value); const [other,setOther]=useState(!!value&&!listed);
 const invalid=!!value&&!isValidTimeZone(value);
 return <Control label={ar?'المنطقة الزمنية':'Timezone'}>
  <select value={other?'__other':value} onChange={e=>{const v=e.target.value;if(v==='__other'){setOther(true);return}setOther(false);onChange(v)}} className="mizan-input text-sm font-semibold" data-no-localize="true">
   {!value&&<option value="">{ar?'اختر المنطقة الزمنية':'Choose a timezone'}</option>}
   {TIMEZONES.map(([id])=><option key={id} value={id}>{timezoneLabel(id,ar)}</option>)}
   <option value="__other">{ar?'منطقة أخرى…':'Another timezone…'}</option>
  </select>
  {other&&<input aria-label={ar?'معرّف المنطقة الزمنية':'Timezone identifier'} aria-invalid={invalid?true:undefined} dir="ltr" placeholder="Europe/Madrid" value={value} onChange={e=>onChange(e.target.value.trim())} className="mizan-input mt-2 text-sm font-semibold"/>}
  {invalid&&<span role="alert" data-no-localize="true" className="mt-1 block text-[11px] font-bold text-[color:var(--danger)]">{ar?'منطقة زمنية غير معروفة — اخترها من القائمة.':'Unknown timezone — choose one from the list.'}</span>}
 </Control>;
};
const TextControl=({label,value,onChange,type='text',kind,min,error}:{label:string;value:string;onChange:(v:string)=>void;type?:string;kind?:'arabic'|'latin';min?:string;error?:string})=><Control label={label}>{type==='date'?<DateInput min={min} aria-invalid={error?true:undefined} value={value} onChange={e=>onChange(e.target.value)} className="text-sm font-semibold"/>:<input type={type} min={min} aria-invalid={error?true:undefined} value={value} onChange={e=>onChange(e.target.value)} lang={kind==='arabic'?'ar':kind==='latin'?'en':undefined} data-mizan-kind={kind} dir={kind==='latin'||type==='email'?'ltr':undefined} className="mizan-input text-sm font-semibold"/>}{error&&<span role="alert" data-no-localize="true" className="mt-1 block text-[11px] font-bold text-[color:var(--danger)]">{error}</span>}</Control>;
/*
 * الخطوة الكسرية كانت تُجمع جمعًا عائمًا، فتُخرج ٣.٥٠٠٠٠٠٠٠٠٠٠٠٠٠٠٤ على الشاشة بدل ٣.٥.
 * التقريب هنا إلى دقّة الخطوة نفسها: قيمةٌ تُعرض للجنة يجب أن تكون قابلة للقراءة والنطق.
 */
/*
 * اختيار الرواية.
 *
 * كان حقلًا نصيًّا حرًّا، فتُكتب «حفص» و«حفص عن عاصم» و«Hafs» في ثلاث فئات فلا يعرف
 * محرك السحب أنها واحدة، وتُكتب روايةٌ لا نملك نصَّها فيُكتشف ذلك يوم المسابقة.
 * صار اختيارًا من جدول المصادر المعتمدة: حفصٌ أولًا وهو الافتراضي، وما سواه معروضٌ
 * ومعطَّلٌ حتى تصل حزمته المعتمدة، ويُقال سببُ التعطيل بدل أن يُخفى الخيار.
 */
/*
 * الفئة تُفتح على روايةٍ أو أكثر.
 *
 * بعض المسابقات تفتح الفئة الواحدة لعدّة روايات ويختار المتسابق روايته عند التسجيل.
 * والأولى هي الافتراضية لمن لم يختر. وما لا نصّ له يبقى معروضًا ومعطَّلًا — إخفاؤه يجعل
 * الجهة تظنّ الرواية غير موجودة أصلًا.
 */
const ReadingControl=({ar,value,extra,onChange,onExtra}:{ar:boolean;value:string;extra?:string[];onChange:(v:string)=>void;onExtra?:(v:string[])=>void})=>{
 const options=readingOptions(DELIVERED_RAWI_IDS);
 const current=options.find(o=>o.value===(value||'').trim());
 const blocked=options.filter(o=>!o.ready);
 const chosen=new Set([current?.value||DEFAULT_READING_VALUE,...(extra||[])]);
 const toggle=(v:string)=>{
  if(!onExtra)return;
  const primary=current?.value||DEFAULT_READING_VALUE;
  if(v===primary)return; /* الافتراضية لا تُنزع؛ تُبدَّل من القائمة أعلاه. */
  onExtra((extra||[]).includes(v)?(extra||[]).filter(x=>x!==v):[...(extra||[]),v]);
 };
 return <Control label={ar?'الرواية المعتمدة':'Approved reading'}>
  <TinySelect value={current?.value||DEFAULT_READING_VALUE} onChange={onChange}>
   {options.map(o=><option key={o.rawiId} value={o.value} disabled={!o.ready}>{(ar?o.labelArabic:o.labelEnglish)+(o.ready?'':ar?' — بانتظار حزمتها':' — package pending')}</option>)}
  </TinySelect>
  {onExtra&&<>
   <div className="mt-2 text-xs font-black text-[#59615c]">{ar?'وروايات أخرى تُقبل في هذه الفئة — اختياري':'Additional readings accepted — optional'}</div>
   <div className="mt-1.5 flex flex-wrap gap-1.5">
    {options.filter(o=>o.ready).map(o=>{const on=chosen.has(o.value);const primary=o.value===(current?.value||DEFAULT_READING_VALUE);
     return <button key={o.rawiId} type="button" disabled={primary} onClick={()=>toggle(o.value)}
      className={`min-h-10 rounded-full border px-2.5 text-xs font-black transition ${on?'border-[color:var(--emerald)] bg-[var(--emerald-soft)] text-[color:var(--emerald)]':'border-[#dedbd2] bg-white text-[#636965]'} ${primary?'opacity-70':''}`}>
      {ar?o.labelArabic:o.labelEnglish}{primary?(ar?' · الافتراضية':' · default'):''}
     </button>})}
   </div>
   <p className="mt-1.5 text-xs leading-5 text-[color:var(--muted)]">{ar?'المتسابق يختار روايته من هذه عند التسجيل، ويُحكَّم ويُسحب له عليها. ومن لم يختر فعلى الافتراضية.':'Participants pick their reading from these at registration; drawing and judging follow their choice.'}</p>
  </>}
  {!!blocked.length&&<p className="mt-1 text-xs leading-5 text-[#8a6536]">{readingUnavailableReason(blocked[0],ar)}</p>}
 </Control>;
};
/*
 * سبب تعذّر إصدار البطاقة بلغة المنظّم.
 *
 * «تحقق من الاتصال والصلاحيات» جملةٌ تصلح لخمس حالات، فلا تدلّ على واحدة. وأكثرها وقوعًا
 * أن رمز دخول الحساب لا يحمل مطالبات الصلاحية، فترفض قواعد السحابة الكتابة وإن كان صاحب
 * الحساب مالك المسابقة نفسه. فيُقال ذلك باسمه، ويُدلّ على موضع إصلاحه.
 */
const journeyIssueNote=(code:string,ar:boolean):string=>{
 if(!code)return '';
 if(!ar)return `The pass opened, but it could not be published to the cloud (${code}).`;
 switch(code){
  case 'CLOUD_WRITE_DENIED':
  case 'CLOUD_REJECTED':
   return 'البطاقة مفتوحة أمامك، لكنها لم تصل السحابة: رمز دخول حسابك لا يحمل مطالبات الصلاحية، فترفض القواعد الكتابة وإن كنت مالك المسابقة. افتح «متقدّم ← البنية الميدانية ← الاستمرارية ← تشخيص السحابة» واضغط «أعد كتابة مطالباتي». وحتى تصل، لن يستطيع وليّ الأمر ولا الكشك التحقق من هذا الرمز.';
  case 'OFFLINE':
   return 'البطاقة مفتوحة، ولم تُرفع لأن الوضع غير متصل. تُرفع وحدها عند عودة الاتصال.';
  case 'NOT_SIGNED_IN':
   return 'البطاقة مفتوحة، ولم تُرفع لعدم وجود جلسة دخول على هذا الجهاز.';
  case 'ROLE_CANNOT_PUBLISH':
   return 'البطاقة مفتوحة، ولم تُرفع لأن دور هذا الحساب لا ينشر بطاقات الرحلة. يرفعها مدير الجهة أو مدير المسابقة.';
  case 'TOKEN_WITHHELD_ON_THIS_DEVICE':
   return 'رمز الرحلة الأصلي غير محفوظ على هذا الجهاز، وإعادة الإصدار تُبطل بطاقةً قد تكون بيد المتسابق. انتظر المزامنة، أو أعد الإصدار صراحةً إن كنت متأكدًا.';
  case 'HOLDER_TOKEN_REPLACED':
   return 'هذا المتسابق سجّل من الرابط العام، ورمزه لم يكن محفوظًا عند الجهة. أُصدرت له بطاقة جديدة من الخادم، والرابط الذي وصله عند التسجيل لم يعد يعمل — فأرسل له هذه البطاقة.';
  case 'HOLDER_TOKEN_REISSUE_FAILED':
   return 'تعذّر إصدار بطاقة من الخادم لهذا المتسابق. تأكد من الاتصال ومن صلاحية حسابك، ثم أعد المحاولة.';
  case 'LAUNCH_PLACEHOLDER':
   return 'البطاقة مفتوحة، ولم تُرفع لأن الموقع العام ما زال في وضع ما قبل الإطلاق.';
  default:
   return 'البطاقة مفتوحة، ولم تصل السحابة بعد. أعد المحاولة، وإن تكرّر فافتح «تشخيص السحابة».';
 }
};
const stepPrecision=(step:number)=>{const text=String(step);const dot=text.indexOf('.');return dot<0?0:text.length-dot-1};
const quantize=(v:number,step:number)=>{const digits=stepPrecision(step);return digits?Number(v.toFixed(digits)):Math.round(v)};
const NumberControl=({label,value,onChange,step=1,min=0,max=9999,hint}:{label:string;value:number;onChange:(v:number)=>void;step?:number;min?:number;max?:number;hint?:string})=>{const clamp=(v:number)=>quantize(Math.max(min,Math.min(max,Number.isFinite(v)?v:min)),step);return <Control label={label}><div className="mizan-control relative flex items-center"><button type="button" aria-label={`إنقاص ${label}`} disabled={value<=min} onClick={()=>onChange(clamp(value-step))} className="mizan-step-btn"><span className="text-xl leading-none" aria-hidden="true">−</span></button><input type="number" inputMode={step<1?'decimal':'numeric'} step={step} min={min} max={max} value={value} aria-label={label} onChange={e=>onChange(clamp(Number(e.target.value)))} className="mizan-number-input flex-1 min-w-0 px-1 text-center text-base font-black outline-none bg-transparent tabular-nums"/><button type="button" aria-label={`زيادة ${label}`} disabled={value>=max} onClick={()=>onChange(clamp(value+step))} className="mizan-step-btn"><Plus className="w-4 h-4"/></button></div>{hint&&<p className="mt-1.5 text-xs leading-5 text-[color:var(--muted)]">{hint}</p>}</Control>};
const MetricCard=({icon:Icon,value,label}:{icon:React.ComponentType<{className?:string}>;value:number|string;label:string})=><div className="mizan-surface p-4 sm:p-5 min-w-0 flex items-center gap-4"><span className="w-14 h-14 shrink-0 rounded-2xl bg-[var(--emerald-soft)] text-[color:var(--emerald)] grid place-items-center"><Icon className="w-7 h-7"/></span><div className="min-w-0"><div className="text-3xl sm:text-4xl font-black tabular-nums truncate py-0.5">{value}</div><div className="text-sm font-bold text-[#555c58] mt-0.5 truncate">{label}</div></div></div>;
const MiniMetric=({value,label}:{value:string;label:string})=><div className="rounded-xl bg-[#f1efe9] p-4"><div className="text-xl font-black">{value}</div><div className="text-[13px] text-[#636965] mt-1">{label}</div></div>;
const workflowLabel=(id:string,ar:boolean)=>({register:ar?'التسجيل':'Register',verify:ar?'التحقق':'Verify',approve:ar?'الاعتماد':'Approve',schedule:ar?'الجدولة':'Schedule',notify:ar?'الإشعار':'Notify',checkin:ar?'الحضور':'Check-in',route:ar?'التوجيه':'Route',draw:ar?'السحب':'Draw',judge:ar?'التحكيم':'Judge',integrity:ar?'النزاهة':'Integrity',seal:ar?'الختم':'Seal',publish:ar?'النشر':'Publish',certificate:ar?'الشهادة':'Certificate'} as Record<string,string>)[id]||id;
/* مسار مصغّر من خمس نقاط للعرض فقط؛ الرتبة من journey-progress، وما ليس في ترتيبها لا نقاط له. */
const DOT_LABELS_AR=['التسجيل','الاعتماد','الحضور والدور','الاختبار','النتيجة'];
const DOT_LABELS_EN=['Registration','Approval','Arrival & queue','Test','Result'];
const DOT_AT=[0,0,1,2,2,2,3,3,4];
const JourneyDots=({status,stage,ar}:{status:string;stage:string;ar:boolean})=>{
  if(!(JOURNEY_ORDER as readonly string[]).includes(status)&&status!=='registered')return null;
  const at=DOT_AT[JOURNEY_ORDER.indexOf(normalizeJourneyStage(stage))];
  const names=ar?DOT_LABELS_AR:DOT_LABELS_EN;
  return <span role="img" aria-label={`${ar?'المرحلة':'Stage'}: ${names[at]} (${at+1}/5)`} title={`${names[at]} · ${at+1}/5`} className="hidden lg:inline-flex items-center gap-0.5">{names.map((_,i)=><span key={i} aria-hidden className={`h-1.5 w-1.5 rounded-full ${i<=at?'bg-[var(--emerald-2)]':'bg-[#d9d6cc]'}`}/>)}</span>;
};
const statusLabel=(s:string,ar:boolean)=>({submitted:ar?'مرسل':'Submitted',under_review:ar?'مراجعة':'Review',approved:ar?'مقبول':'Approved',checked_in:ar?'حضر':'Checked in',in_queue:ar?'ينتظر':'Waiting',in_session:ar?'داخل اللجنة':'In session',tested:ar?'اختبر':'Tested',appealed:ar?'اعتراض':'Appeal',certified:ar?'معتمد':'Certified',draft:ar?'مسودة':'Draft',rejected:ar?'مرفوض':'Rejected',registered:ar?'مسجّل':'Registered',withdrawn:ar?'منسحب':'Withdrawn',absent:ar?'غائب':'Absent',no_show:ar?'لم يحضر':'No show',disqualified:ar?'مستبعد':'Disqualified',sealed:ar?'مختوم':'Sealed',published:ar?'منشور':'Published'} as Record<string,string>)[s]||(ar?'—':s);
