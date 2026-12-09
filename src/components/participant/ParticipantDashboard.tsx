import { GlassTabBar } from '../layout/GlassTabBar';
import { Spread } from '../layout/Spread';
import { displayTime, displayNumber } from '../../lib/display-format';
import React, { useMemo, useRef, useState } from 'react';
import { DnaRing, DnaStepper } from '../dna/DnaKit';
import { useValueFlash } from '../dna/useMotion';
import { CertificateModal } from '../admin/ResultsDocuments';
import { localizedCountry } from '../../lib/ui-language';
import { Award, BadgeCheck, BookOpen, Printer, AlertTriangle, Trophy, CalendarClock, Check, FileText, MapPin, QrCode, ShieldCheck, Sparkles, ArrowLeftRight, ArrowLeft, ArrowRight, Clock, Info} from 'lucide-react';
import { useAppStore } from '../../lib/store';
import { getCompetitionPolicy } from '../../lib/competition-config';
import { describeScope, scopeMetrics } from '../../lib/quran-scope';
import { TestCompletePanel } from './CompletionSeal';
import { FairnessReceipt } from './FairnessReceipt';
import { resolveQuestionCount } from '../../lib/scope-engine';
import { describeStanding, normalizeAwardPolicy, resolveAwards } from '../../lib/award-places';
import { Badge } from '../design-system/Badge';
import { QueueRibbon } from '../design-system/QueueRibbon';
import { Button } from '../design-system/Button';
import { RegistrationFlow } from '../public/RegistrationFlow';
import { RealQRCode, makeMizanPassPayload } from '../design-system/RealQRCode';
import { TearOffQueueTicket } from '../design-system/TearOffQueueTicket';
import { MushafListens } from './MushafListens';
import { RecitationResultCard } from './RecitationResultCard';
import { deliveryReadingKeyFor } from '../judge/OfficialMushafSurface';
import { practiceReadingFor } from '../../lib/quran-intelligence';
import { deriveJourneyStage, displayParticipantName, formatParticipantCode } from '../../lib/journey-progress';
import { arPlural, AR_NOUNS } from '../../lib/arabic-plural';
import { useDialogBehavior } from '../../lib/useDialogBehavior';

// Shared so the visible labels and the spoken ones can never drift apart.
const STEP_LABELS=[{ar:'التسجيل',en:'Register'},{ar:'القبول',en:'Approve'},{ar:'الحضور',en:'Arrive'},{ar:'الاختبار',en:'Recite'},{ar:'الشهادة',en:'Certificate'}];

/*
 * صفحة المتسابق كانت رصًّا عموديًّا: البطاقة، والإحماء، والتدرّب، وتذكرة الدور، والنتيجة،
 * والسجل، والشهادة — كلها مفتوحة معًا في عمود واحد يُمرَّر. وكل قسم منها يخصّ لحظة مختلفة
 * من يومه، فلا يحتاج إليها مجتمعةً في أي لحظة.
 *
 * صارت ثلاثة تبويبات بحسب ما يسأل عنه: أين دوري، وكيف أستعد، وماذا بقي عندي. وبطاقة
 * الهوية وحدها فوق التبويبات لأنها جوابُ سؤالٍ رابع لا يفارقه: من أنا وأين وصلت.
 *
 * والتبويب لا يظهر إن لم يكن خلفه شيء: «استعدادك» يختفي بدخوله اللجنة، و«سجلّك» لا يوجد
 * قبل أول شهادة. تبويبٌ فارغ زحمة مثل القسم الفارغ تمامًا.
 */
import { NativeNav } from '../../native/NativeNavPublisher';
type Tab='journey'|'prepare'|'record';

export const ParticipantDashboard: React.FC = () => {
 const store=useAppStore(); const {language,currentUser,participants,results,certificates,participantPassport,competition,checkInParticipant,judgeSubmissions}=store; const ar=language==='ar';
 // يُحلّ المتسابق قبل الخطّافات: الفئة تُشتق منه، والخروج المبكر بعدها لا يجوز أن يتخطّى خطّافًا.
 const participant=participants.find(p=>p.competitionId===competition.id&&String(p.email||'').toLowerCase()===currentUser.email.toLowerCase());
 const category=competition.categories.find(c=>c.id===participant?.categoryId);
 /*
  * نطاق التدرّب = النطاق الذي سيُسأل فيه بعينه.
  *
  * كان يُشتق من عدد أجزاء الفئة بافتراض أن النطاق يبدأ من الجزء الأول — وهو افتراضٌ يخطئ
  * كلما اختار المتسابق نطاقه بنفسه، أو بدأت الفئة من وسط المصحف. صار يُقرأ من نطاقه
  * المعتمد نفسه، فلا يتدرّب على ما لن يُسأل فيه ولا يُحرم مما سيُسأل فيه.
  */
 const scopeResolution=participant?store.participantEffectiveScope(participant.id):null;
 /*
  * هل يُوزَّع سؤاله على مناطق — نعم أو لا، لا حدودَ ولا عدد.
  *
  * المتسابق يسأل «من أين سيسألونني؟»، وكانت الشاشة تجيبه بحدود المناطق مفصّلةً. وهي
  * خريطةٌ لا طمأنة: ثلاثُ مناطقَ وثلاثةُ أسئلة تعني سؤالًا من كلِّ ثلث، فينكمش ما
  * يُراجعه. فبقي المعنى — أن سؤاله لا يتجمّع في موضعٍ واحد — وذهب التفصيل إلى حيث
  * يخصّ: لوحةُ محرّك الأسئلة عند المنظّم.
  */
 const [tab,setTab]=useState<Tab>('journey');
 const [showRegistration,setShowRegistration]=useState(false); const [showAppeal,setShowAppeal]=useState(false); const [appealText,setAppealText]=useState(''); const [showCert,setShowCert]=useState(false); const [showReceipt,setShowReceipt]=useState(false); const [showResult,setShowResult]=useState(false); const resultRef=useRef<HTMLElement|null>(null);
 /* نافذةُ الاعتراض كانت بلا لوحة مفاتيح: لا يدخلها التركيز، ولا يغلقها Escape، ويخرج منها Tab إلى الصفحة خلفها.
    فتأخذ سلوكَ النوافذ المشترك، ويقع التركيزُ على حقل السبب مباشرة. */
 const appealRef=useRef<HTMLDivElement|null>(null);
 useDialogBehavior(showAppeal,()=>setShowAppeal(false),appealRef);
 const policy=getCompetitionPolicy(competition);
 const result=results.find(r=>r.competitionId===competition.id&&r.participantId===participant?.id);
 const cert=certificates.find(c=>c.competitionId===competition.id&&c.participantId===participant?.id);
 if(showRegistration) return <RegistrationFlow onSuccess={()=>setShowRegistration(false)}/>;
 if(!participant) return <div className="max-w-xl mx-auto px-4 py-16 text-center"><h1 className="font-display text-2xl font-black">{ar?'ابدأ مشاركتك':'Start your participation'}</h1><Button className="mt-5" onClick={()=>setShowRegistration(true)}>{ar?'تسجيل':'Register'}</Button></div>;
 /* الحالة الفعلية لا المكتوبة وحدها: نتيجةٌ أو شهادةٌ أو تقييمٌ مقفل يعني أن تلاوته انتهت، ولو تأخّر تحديث السجل. */
 const status=deriveJourneyStage({status:participant.status,hasResult:!!result,hasCertificate:!!cert,hasLockedScores:(judgeSubmissions||[]).filter(s=>s.participantId===participant.id&&s.locked).length>=Math.max(1,competition.ruleSet?.judgesCountPerPanel??1),inSession:store.activeSession?.participant?.id===participant.id&&!store.activeSession.isLocked});
 const step=statusStep(status);
 /* انتهت تلاوته: لا طابور ولا انتظار بعد اليوم، بل حالةُ «انتهى اختبارك» وحدها. */
 const finished=status==='tested'||status==='certified'||status==='appealed';
 const committee=store.committees.find(c=>c.competitionId===competition.id&&c.id===participant.assignedCommitteeId);
 /*
  * ما يعنيه رقمه.
  *
  * «٩٧.٤٠ · الترتيب ٢» رقمان لا يقولان له هل نال مركزًا أم لا: المركز عندنا عتبةٌ معلنة
  * لا ترتيبًا، وقد يُحجب المركز الأول ولا ينال الثانيَ أحد. فيُقال له صريحًا بأيّ مسطرة
  * قيس، وأنه «ضمن المنافسة» إن بلغ عتبتها، بدل أن يستنتج.
  */
 const standing=useMemo(()=>{
  if(!result||!participant)return undefined;
  const peers=results.filter(r=>r.competitionId===competition.id&&r.categoryId===result.categoryId);
  const outcome=resolveAwards({
   policy:normalizeAwardPolicy(policy.results.awards),
   tieBreakRules:competition.ruleSet?.tieBreakRules,
   candidates:peers.map(r=>({participantId:r.participantId,participantCode:r.participantCode,finalScore:r.finalScore,maxScore:100,criterionScores:r.criterionScores,penaltyCount:r.penaltyCount})),
  });
  return outcome.standings.get(participant.id);
 },[result?.id,result?.finalScore,results.length,competition.id,participant?.id,policy.results.awards]);
 const awardsPolicy=normalizeAwardPolicy(policy.results.awards);
 /* العتبة تتبع نوع الترتيب: المركز/التعادل يحكمهما minimumPercentage للمركز، و«ضمن المنافسة» تحكمه العتبة العامة، وغيرهما بلا عتبة. */
 const standingThreshold=standing?.kind==='place'||standing?.kind==='contested'?standing.place.minimumPercentage:standing?.kind==='competing'?awardsPolicy.competingThresholdPercentage:null;normalizeAwardPolicy(policy.results.awards).competingThresholdPercentage;
 const resultVisible=policy.results.visibility==='immediate'||policy.results.visibility==='private_only'||result?.status==='published'||result?.status==='sealed';
 const passPayload=makeMizanPassPayload(participant.code);
 const queueEstimate=store.getQueueEstimate(participant.id);
 /* رقمٌ ينتظره المتسابق: إذا نقص أضأناه مرةً واحدة بهدوء، بلا عدٍّ تصاعدي. */
 const aheadDropped=useValueFlash(queueEstimate?.ahead??0,'drop');
 // التدرّب يكون على رواية المتسابق نفسها؛ رواية بلا حزمة تسليم لا تفتح الاستوديو أصلًا.
 const practiceReading=deliveryReadingKeyFor({riwaya:participant.riwaya});
 const passportRows=participantPassport.filter(x=>x.participantId===participant.id&&x.competitionId===competition.id);
 /*
  * الاستعداد لا يُغلق إلا لحظة وقوفه أمام اللجنة.
  *
  * كان مشروطًا بثلاث حالات (مقبول · حاضر · بالانتظار)، فكان المتسابق المسجَّل الذي لم يُقبل
  * بعد — وهو أحوج الناس إلى التدرّب — لا يرى الباب أصلًا، ويختفي عمّن اختُبر فلم يعد يجد
  * مواضعه ولا تجربته. والتهيئة والتجربة لا تكشفان شيئًا ولا تمسّان درجة، فلا سبب لحجبهما
  * إلا اللحظة الوحيدة التي يضرّه فيها الانشغال: وهو داخل اللجنة.
  */
 const canPrepare=status!=='in_session'; const hasRecord=passportRows.length>0||!!cert;
 // تبويبٌ اختاره ثم زال سببه (دخل اللجنة مثلًا) يعود إلى «دورك» بدل أن يترك فراغًا.
 const activeTab:Tab=(tab==='prepare'&&!canPrepare)||(tab==='record'&&!hasRecord)?'journey':tab;

 /* الاستعداد صار تجربةً واحدة: المصحف يسمعك.
  * حذفنا الاستوديو/الإحماء/التجربة المنفصلة لأنها تعيد نفس المهمة في ثلاث واجهات،
  * بينما الاختبار الذكي نفسه يستطيع أن يحمل الصفحة والتلاوة والتغذية الراجعة. */
 const practiceEngine=practiceReadingFor(practiceReading);

 return <Spread className="max-w-3xl mx-auto px-4 sm:px-6 py-7 space-y-4">
  <NativeNav items={[{id:'journey',symbol:'mappin.and.ellipse',label:ar?'دورك':'Your turn',tab:true},...(canPrepare?[{id:'prepare',symbol:'sparkles',label:ar?'استعدادك':'Prepare',tab:true}]:[]),...(hasRecord?[{id:'record',symbol:'rosette',label:ar?'سجلّك':'Your record',tab:true}]:[])]} active={activeTab} onOpen={id=>setTab(id as Tab)}/>
  <section data-duo="aside" className="mizan-surface mz-pt-hero p-6 sm:p-8"><div className="flex flex-col-reverse items-start gap-y-2 sm:flex-row sm:flex-wrap-reverse sm:justify-between sm:gap-x-4"><div className="min-w-[12rem] max-w-full flex-1"><div className="mizan-code whitespace-nowrap" dir="ltr">{formatParticipantCode(participant.code)}<small>{ar?'رقم وصولك':'your arrival code'}</small></div><h1 className="font-display text-3xl sm:text-4xl font-black mt-2 [overflow-wrap:anywhere]">{displayParticipantName(ar?participant.fullNameArabic||participant.fullName:participant.fullName||participant.fullNameArabic,participant.code,ar)}</h1><p className="text-xs text-[color:var(--muted)] mt-1">{localizedCountry(participant.country,ar)} · {participant.riwaya}</p></div><Badge>{statusText(status,ar)}</Badge></div><DnaStepper className="!mt-7" size="md" reveal={step<5} playKey={`dash:${participant.id}`} ariaLabel={ar?'مراحل رحلتك':'Your journey'} stateText={ar?{current:'أنت هنا',pending:'لاحقًا'}:{done:'done',current:'you are here',pending:'upcoming',returned:'returned',blocked:'blocked'}} steps={[1,2,3,4,5].map(n=>({key:String(n),label:ar?STEP_LABELS[n-1].ar:STEP_LABELS[n-1].en,state:n<step?'done':n===step?'current':'pending'}))}/></section>

  {/* الهاتف: التبويبات نفسها على قطعة زجاج واحدة؛ الشريط الأصلي بعدها يبقى للحاسوب والدوو (dock-motion.css). */}
  {(canPrepare||hasRecord)&&<GlassTabBar data-duo="aside" rtl={ar} label={ar?'أقسام صفحتك':'Your sections'} active={activeTab} onSelect={id=>setTab(id as Tab)} tabs={[{id:'journey',icon:MapPin,label:ar?'دورك':'Your turn'},...(canPrepare?[{id:'prepare',icon:Sparkles,label:ar?'استعدادك':'Prepare'}]:[]),...(hasRecord?[{id:'record',icon:Award,label:ar?'سجلّك':'Your record'}]:[])]}/>}
  {(canPrepare||hasRecord)&&<div data-duo="aside" className="mizan-tabs mz-native-dup mz-has-glass" role="tablist" aria-label={ar?'أقسام صفحتك':'Your sections'}>
   <TabButton active={activeTab==='journey'} onClick={()=>setTab('journey')} icon={MapPin} label={ar?'دورك':'Your turn'}/>
   {canPrepare&&<TabButton active={activeTab==='prepare'} onClick={()=>setTab('prepare')} icon={Sparkles} label={ar?'استعدادك':'Prepare'}/>}
   {hasRecord&&<TabButton active={activeTab==='record'} onClick={()=>setTab('record')} icon={Award} label={ar?'سجلّك':'Your record'}/>}
  </div>}

  {activeTab==='journey'&&<>
  {status==='approved'&&<section className="mizan-surface p-6 sm:p-8 text-center"><div className="w-12 h-12 rounded-2xl bg-[var(--emerald-soft)] text-[color:var(--emerald)] grid place-items-center mx-auto"><QrCode className="w-6 h-6"/></div><h2 className="text-xl font-black mt-4">{ar?'بطاقتك جاهزة':'Your pass is ready'}</h2><div className="mt-5 w-44 h-44 border-8 border-white outline outline-1 outline-[#deddd6] bg-white rounded-2xl mx-auto grid place-items-center overflow-hidden"><RealQRCode value={passPayload} size={160} label={ar?'رمز دخول ميزان':'MIZAN entry pass'}/></div><div className="mt-3 text-lg font-black tabular-nums text-[#3f4642]" dir="ltr">{formatParticipantCode(participant.code)}</div><div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-[#626a65]"><span className="flex items-center gap-1.5"><CalendarClock className="w-4 h-4"/>{participant.arrivalSlot||(ar?'يُحدد بعد الجدولة':'Set after scheduling')}</span><span className="flex items-center gap-1.5"><MapPin className="w-4 h-4"/>{competition.venueName}</span></div>{policy.operations.selfCheckIn&&<Button className="mt-6" onClick={()=>checkInParticipant(participant.id,'mobile_self')}>{ar?'أنا وصلت':'I’m here'}</Button>}</section>}

  {/*
    نقلٌ جرى له وهو ينتظر. لا يُفاجَأ بلجنةٍ تبدّلت ولا برقمٍ تأخّر: يُقال له من أين وإلى
    أين، وكم انتظر، وأين كان سيقع لولا مراعاة انتظاره وأين وقع بها.
  */}
  {participant.lastQueueTransfer&&status==='in_queue'&&<section className="rounded-2xl border border-[#d8c7a7] bg-[#fffaf0] p-5">
   <div className="flex items-start gap-3">
    <span className="w-9 h-9 rounded-xl bg-white grid place-items-center shrink-0"><ArrowLeftRight className="w-4 h-4 text-[#7a5c2e]"/></span>
    <div className="min-w-0">
     <div className="text-xs font-black text-[#604724]">{ar?'تغيّرت لجنتك':'Your panel changed'}</div>
     <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-black text-[#604724]">
      <span className="rounded-lg bg-white px-2.5 py-1 tabular-nums">{participant.lastQueueTransfer.fromCommitteeCode}</span>
      {ar?<ArrowLeft className="h-4 w-4" aria-hidden="true"/>:<ArrowRight className="h-4 w-4" aria-hidden="true"/>}
      <span className="rounded-lg bg-white px-2.5 py-1 tabular-nums">{participant.lastQueueTransfer.toCommitteeCode}</span>
      <span className="inline-flex items-center gap-1 rounded-lg bg-white/70 px-2.5 py-1 text-xs tabular-nums"><Clock className="h-3.5 w-3.5" aria-hidden="true"/>{ar?`انتظرت ${participant.lastQueueTransfer.waitedMinutes} د`:`waited ${participant.lastQueueTransfer.waitedMinutes} min`}</span>
      {participant.lastQueueTransfer.equityApplied&&<span className="inline-flex items-center gap-1 rounded-lg bg-white/70 px-2.5 py-1 text-xs tabular-nums">{ar?`#${participant.lastQueueTransfer.positionIfAppended} ← #${participant.lastQueueTransfer.fairPosition}`:`#${participant.lastQueueTransfer.positionIfAppended} → #${participant.lastQueueTransfer.fairPosition}`}</span>}
     </div>
     <details className="mt-1.5 text-xs leading-6 text-[#6b5b45]"><summary className="inline-flex cursor-pointer list-none items-center gap-1 font-bold"><Info className="h-3.5 w-3.5" aria-hidden="true"/>{ar?'التفاصيل':'Details'}</summary>
      {participant.lastQueueTransfer.equityApplied
       ?<p className="mt-1">{ar
        ?`انتظارك السابق محسوب لك: انتظرت ${arPlural(participant.lastQueueTransfer.waitedMinutes, AR_NOUNS.minute)}، فلم تبدأ من آخر الطابور. كان موضعك سيكون رقم ${participant.lastQueueTransfer.positionIfAppended}، وصار رقم ${participant.lastQueueTransfer.fairPosition}.`
        :`Your earlier wait counts: you had waited ${participant.lastQueueTransfer.waitedMinutes} min, so you did not restart at the back. You would have been ${participant.lastQueueTransfer.positionIfAppended}; you are ${participant.lastQueueTransfer.fairPosition}.`}</p>
       :<p className="mt-1">{ar?`انتقل دورك معك. انتظرت ${participant.lastQueueTransfer.waitedMinutes} دقيقة قبل النقل.`:`Your turn moved with you. You had waited ${participant.lastQueueTransfer.waitedMinutes} min before the move.`}</p>}
      <div className="mt-1 text-[#8a7a62]">{ar?'السبب: ':'Reason: '}{participant.lastQueueTransfer.reason}</div>
     </details>
    </div>
   </div>
  </section>}
  {status==='in_queue'&&<section className="mizan-surface p-7 text-center"><TearOffQueueTicket number={participant.originalQueueNumber||participant.queueNumber||1} committee={committee?.code} ar={ar}/><div className="mizan-kicker mt-2">{ar?'حالة الدور':'QUEUE STATUS'}</div><div className="text-4xl font-black mt-2"><span className="inline-block rounded-xl px-2" data-mz-flash={aheadDropped?'':undefined}>{queueEstimate?.ahead??0}</span></div><div className="text-sm font-bold mt-2">{(queueEstimate?.ahead||0)===0?(ar?'أنت التالي':'You’re next'):(ar?'متسابق أمامك':'ahead')}</div>{queueEstimate&&<QueueRibbon total={queueEstimate.basis.queueSize} youAt={queueEstimate.ahead+1} ar={ar} className="justify-center mt-4 text-[color:var(--emerald)]"/>}{queueEstimate&&<div className="mt-5 grid grid-cols-2 gap-2"><div className="rounded-xl bg-[#f1efe9] p-3"><div className="text-lg font-black">~{queueEstimate.estimatedWaitMinutes}</div><div className="text-[11px] text-[color:var(--muted)]">{ar?'دقيقة تقديريًا':'estimated min'}</div></div><div className="rounded-xl bg-[#f1efe9] p-3"><div className="text-lg font-black">{displayTime(queueEstimate.expectedTurnAt,ar)}</div><div className="text-[11px] text-[color:var(--muted)]">{ar?'وقت متوقع':'estimated turn'}</div></div></div>}<div className="mt-2 text-[11px] text-[color:var(--muted)]">{ar?'يتغير التقدير مع حركة اللجان.':'Estimate updates with live flow.'}</div><div className="mt-4 text-xs font-bold text-[#626a65]">{committee?.code||'—'} · {ar?committee?.nameArabic:committee?.name}</div></section>}

  {status==='in_session'&&<section className="mizan-surface p-7 text-center bg-[var(--surface)]"><span className="inline-flex w-3 h-3 rounded-full bg-[var(--emerald-2)]"/><h2 className="text-2xl font-black mt-4">{ar?'اختبارك جارٍ الآن':'Your recitation is in progress'}</h2><p className="text-xs text-[color:var(--muted)] mt-2">{ar?'المحكم يستمع. لا تحتاج إلى أي إجراء.':'The judges are listening. No action is required from you.'}</p></section>}

  {finished&&<TestCompletePanel ar={ar} resultReady={resultVisible&&!!result} onShowResult={()=>{setShowResult(true);window.setTimeout(()=>resultRef.current?.scrollIntoView?.({behavior:'smooth',block:'start'}),50)}} onShowCertificate={cert?()=>setShowCert(true):undefined}/>}
  {finished&&resultVisible&&result&&showResult&&<section ref={resultRef} className="mizan-surface p-6 sm:p-8"><div className="flex items-center justify-between gap-4"><div><div className="mizan-kicker">{ar?'بعد الاختبار':'AFTER RECITATION'}</div><h2 className="text-xl font-black mt-1">{ar?'نتيجتك':'Your result'}</h2></div><ShieldCheck className="w-6 h-6 text-[color:var(--emerald-2)]"/></div>{<>
   {/*
     * بطاقة النتيجة: الوجه الذي يخرج من ميزان إلى الناس.
     *
     * كانت النتيجة رقمين باهتين في صندوقين رماديين، ومعها أقوى ما تملكه المنظومة — ختمُ
     * السلسلة — لا يُقال أصلًا. وهذه اللحظة بعينها هي التي يُصوّرها المتسابق
     * وأهله ويشاركونها، فتُقال فيها الحقيقة كاملةً وبشكلٍ يليق بها. ولا تُفتح قبل أن
     * تصير النتيجة معلنةً بسياسة المسابقة، فلا تسبق البطاقةُ الإعلان.
     */}
   <div className="mt-6"><RecitationResultCard ar={ar}
    participantName={displayParticipantName(ar?participant.fullNameArabic||participant.fullName:participant.fullName||participant.fullNameArabic,participant.code,ar)}
    participantCode={participant.code}
    riwaya={participant.riwaya}
    categoryName={ar?(category?.nameArabic||category?.name):category?.name}
    finalScore={result.finalScore}
    sealed={result.status==='sealed'||result.status==='published'}/></div>
   <div className="mt-3 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-[#f1efe9] p-5 text-center"><Trophy className="mx-auto h-7 w-7 text-[#89673a]"/><div className="mt-1 text-4xl font-black">#{result.rank||'—'}</div><div className="text-sm font-bold text-[color:var(--muted)] mt-1">{ar?'الترتيب':'Rank'}</div></div>{standing?<div className="rounded-2xl border border-[#cddbd3] bg-[#F7FAF8] p-5 grid place-items-center text-center"><div className="grid justify-items-center gap-2"><DnaRing draw playKey={`standing:${participant.id}`} value={standing.percentage} max={100} size={72} stroke={6} tone="accent" label={<span className="text-sm font-black tabular-nums">{displayNumber(standing.percentage,ar)}٪</span>} sublabel={undefined} ariaLabel={standingThreshold===null?(ar?`${standing.percentage}٪ من الدرجة الكاملة`:`${standing.percentage}% of the full score`):(ar?`${standing.percentage}٪ من الدرجة الكاملة، والعتبة ${standingThreshold}٪`:`${standing.percentage}% of the full score; the threshold is ${standingThreshold}%`)}/><div className="text-lg font-black leading-7 text-[color:var(--emerald)]">{describeStanding(standing,ar)}</div>{standingThreshold!==null&&<div className="inline-flex items-center gap-1 text-xs font-bold text-[color:var(--muted)]"><Award className="h-3.5 w-3.5" aria-hidden="true"/>{ar?`العتبة ${displayNumber(standingThreshold,ar)}٪`:`Threshold ${standingThreshold}%`}</div>}</div></div>:<div className="rounded-2xl bg-[#f1efe9] p-5 text-center"><div className="text-4xl font-black">{result.finalScore.toFixed(2)}</div><div className="text-sm font-bold text-[color:var(--muted)] mt-1">{ar?'الدرجة':'Score'}</div></div>}</div>{standing&&<p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-[color:var(--muted)]"><Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true"/>{ar?'المركز بنسبة معلنة مسبقًا.':'Places follow a percentage published in advance.'}</p>}</>}<div className="mt-5 grid grid-cols-2 gap-3 text-sm font-black text-[color:var(--emerald)]">{policy.appeals.enabled&&resultVisible&&<button onClick={()=>setShowAppeal(true)} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-[#cddbd3] bg-white px-3 hover:bg-[#F7FAF8]"><AlertTriangle className="h-5 w-5"/>{ar?'اعتراض':'Appeal'}</button>}<button onClick={()=>setShowReceipt(true)} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-[#cddbd3] bg-white px-3 hover:bg-[#F7FAF8]"><Printer className="h-5 w-5"/>{ar?'إيصال النزاهة':'Fairness receipt'}</button></div></section>}
   {/* النطاق ثابت حسب الفئة؛ لا توجد شاشة اختيار ثانية للمتسابق. سطرٌ واحد بأيقونة، والأرقام التفصيلية تحت «التفاصيل» لمن يريدها. */}
   {scopeResolution&&!finished&&<details className="mizan-surface group p-5 sm:p-6"><summary className="flex cursor-pointer list-none items-center gap-4 min-h-12"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[var(--emerald-soft)] text-[color:var(--emerald)]"><BookOpen className="h-7 w-7"/></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-[color:var(--muted)]">{ar?'نطاق الفئة':'Category range'}</span><span className="block text-xl font-black">{scopeResolution.blocked?(ar?'لم يُحدَّد بعد':'Not set yet'):describeScope(scopeResolution.scope,ar)}</span></span>{!scopeResolution.blocked&&<span className="shrink-0 text-sm font-bold text-[color:var(--emerald)] underline-offset-4 group-open:hidden">{ar?'التفاصيل':'Details'}</span>}</summary><p className="mt-3 text-sm leading-7 text-[color:var(--muted)]">{scopeResolution.blocked?(ar?'راجع إدارة المسابقة.':'Contact the organizer.'):(ar?'لن تُسأل خارج هذا النطاق.':'You will only be asked within this range.')}</p>{!scopeResolution.blocked&&<ScopeCounts scope={scopeResolution.scope} ar={ar}/>}</details>}
  </>}

  {activeTab==='prepare'&&<>
   <section className="mizan-surface p-5 sm:p-6">
    <div className="flex items-start gap-3">
     <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--emerald-soft)] text-[color:var(--emerald)]"><Sparkles className="h-5 w-5"/></span>
     <div><div className="mizan-kicker">{ar?'استعدادك':'PREPARE'}</div><h2 className="mt-1 text-xl font-black">{ar?'تدرّب: اقرأ والمصحف يسمعك':'Practice: recite, the Mushaf listens'}</h2>
      <p className="mt-1 text-sm leading-7 text-[color:var(--muted)]">{ar?'بعد التلاوة يريك مواضع المراجعة.':'Afterwards it shows what to review.'}</p></div>
    </div>
   </section>
   {scopeResolution&&!scopeResolution.blocked?<MushafListens ar={ar}
    scope={scopeResolution.scope}
    deliveryReading={practiceReading}
    listening={practiceEngine}
    owner={participant.id}/>:<p className="mizan-surface p-6 text-center text-xs text-[color:var(--muted)]">{ar?'يلزم اعتماد نطاق الفئة قبل فتح الاختبار الذكي.':'The category range must be approved before smart practice opens.'}</p>}
  </>}

  {activeTab==='record'&&<>
   {passportRows.length>0&&<section className="mizan-surface p-5"><div className="mizan-kicker">{ar?'سجل مشاركات ميزان':'MIZAN PASSPORT'}</div><div className="mt-3 space-y-2">{passportRows.slice(0,3).map(x=><div key={x.id} className="flex items-center gap-3 rounded-xl bg-[#f3f1eb] p-3"><BadgeCheck className="w-4 h-4 text-[color:var(--emerald-2)]"/><div className="flex-1 min-w-0"><div className="text-xs font-bold leading-5 break-words">{ar?(x.competitionNameArabic||x.competitionName):x.competitionName}</div><div className="text-[11px] text-[color:var(--muted)] mt-1">{x.year} · {ar?(x.categoryNameArabic||x.categoryName):x.categoryName}</div></div><Badge variant={x.verified?'emerald':'neutral'}>{x.verified?(ar?'موثق':'Verified'):(ar?'غير موثق':'Unverified')}</Badge></div>)}</div></section>}
   {cert&&<section className="mizan-surface p-6 flex items-center gap-4"><span className="w-12 h-12 rounded-2xl bg-[var(--amber-soft)] text-[#89673a] grid place-items-center"><Award className="w-6 h-6"/></span><div className="flex-1"><div className="font-black">{ar?'الشهادة جاهزة':'Certificate ready'}</div><div className="text-[11px] text-[color:var(--muted)] mt-1">{cert.certificateNumber}</div></div><Button variant="outline" onClick={()=>setShowCert(true)} icon={<FileText className="w-4 h-4"/>}>{ar?'فتح':'Open'}</Button></section>}
  </>}

  {showAppeal&&<div role="dialog" aria-modal="true" aria-label={ar?'اعتراض':'Appeal'} className="fixed inset-0 z-50 bg-black/25 backdrop-blur-sm grid place-items-center p-4"><div ref={appealRef} className="mizan-surface p-6 w-full max-w-lg"><div className="flex items-center justify-between gap-4"><div><div className="mizan-kicker">{ar?'اعتراض':'APPEAL'}</div><h3 className="text-xl font-black mt-1">{ar?'طلب مراجعة علمية':'Scientific review request'}</h3></div><button type="button" onClick={()=>setShowAppeal(false)} className="min-h-11 rounded-xl px-3 text-xs font-bold text-[#5f6662] hover:bg-black/5">{ar?'إغلاق':'Close'}</button></div><textarea value={appealText} onChange={e=>setAppealText(e.target.value)} aria-label={ar?'سبب طلب المراجعة':'Reason for review'} className="mizan-textarea mt-5 min-h-32 text-sm resize-none" placeholder={ar?'اذكر الموضع أو سبب طلب المراجعة باختصار':'Briefly state the segment or reason for review'}/><div className="mt-4 flex justify-end"><Button disabled={!appealText.trim()} onClick={()=>{store.submitAppeal(participant.id,'scoring_miscalculation',appealText);setShowAppeal(false);setAppealText('')}}>{ar?'إرسال':'Submit'}</Button></div></div></div>}
  {/* الشهادة نفسها كما تُطبع — لا بطاقةُ رقمٍ تحت اسم. */}
  {showReceipt&&(()=>{const receipt=store.getFairnessReceipt(participant.id);return receipt?<FairnessReceipt receipt={receipt} ar={ar} participantName={displayParticipantName(ar?participant.fullNameArabic||participant.fullName:participant.fullName||participant.fullNameArabic,participant.code,ar)} competitionName={ar?competition.nameArabic||competition.name:competition.name} onClose={()=>setShowReceipt(false)}/>:null})()}
  {showCert&&cert&&<CertificateModal cert={cert} ar={ar} showScore={getCompetitionPolicy(competition).certificates.showScore} onClose={()=>setShowCert(false)}/>}

 </Spread>
}
const TabButton=({active,onClick,icon:Icon,label}:{active:boolean;onClick:()=>void;icon:React.ComponentType<{className?:string}>;label:string})=><button type="button" role="tab" aria-selected={active} onClick={onClick} className={`mizan-tab ${active?'is-active':''}`}><Icon className="w-4 h-4"/>{label}</button>;
const statusStep=(s:string)=>s==='draft'||s==='submitted'||s==='under_review'?1:s==='approved'?2:s==='checked_in'||s==='in_queue'?3:s==='in_session'?4:5;
const statusText=(s:string,ar:boolean)=>({submitted:ar?'قيد الاستلام':'Submitted',under_review:ar?'قيد المراجعة':'Under review',approved:ar?'مقبول':'Approved',checked_in:ar?'تم الحضور':'Checked in',in_queue:ar?'بالانتظار':'Waiting',in_session:ar?'داخل اللجنة':'In session',tested:ar?'انتهى الاختبار':'Finished',certified:ar?'معتمد':'Certified',appealed:ar?'اعتراض':'Appeal'} as Record<string,string>)[s]||s;

/* من النطاق رقمان فقط يفهمهما كل أحد: الأجزاء والآيات. */
const ScopeCounts=({scope,ar}:{scope:Parameters<typeof scopeMetrics>[0];ar:boolean})=>{const m=scopeMetrics(scope);const nf=(n:number)=>displayNumber(n,ar);return <dl className="mt-4 grid grid-cols-2 gap-3">{[[ar?'الأجزاء':'Juz',nf(m.juzEquivalent)],[ar?'الآيات':'Ayat',nf(m.ayahCount)]].map(([l,v])=><div key={l} className="rounded-2xl bg-[#F7FAF8] border border-[#cddbd3] p-4 text-center"><dd className="text-3xl font-black tabular-nums text-[color:var(--emerald)]">{v}</dd><dt className="mt-1 text-base font-bold text-[color:var(--muted)]">{l}</dt></div>)}</dl>};
