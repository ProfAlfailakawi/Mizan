import { Spread } from '../layout/Spread';
import React, { useEffect, useMemo, useState } from 'react';
import { useTabAnchor } from '../../lib/use-tab-anchor';
import { Ratio } from '../design-system/Ratio';
import {bilingualName,  arCount, reviewReasonLabel, uiToken } from '../../lib/ui-language';
import { AlertTriangle, BadgeCheck, Clock3, Gauge, Mic2, RadioTower, Server, UsersRound, WifiOff, Sparkles, ChevronDown, DoorOpen, Scale, LogOut } from 'lucide-react';
import { DnaFlashValue, DnaHeat, DnaIconTile, DnaStepper } from '../dna/DnaKit';
import { useAppStore } from '../../lib/store';
import { INCIDENT_TYPE_ARABIC, incidentTitle } from '../../lib/incident-language';
import { Badge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { Pictogram } from '../design-system/Pictogram';
import { QueueJustice } from './QueueJustice';
import { WaveDistribution } from './WaveDistribution';
import { DayRetrospective } from './DayRetrospective';
import { HallScreenPublisher } from './HallScreenPublisher';
import { ContinuityRecovery } from './ContinuityRecovery';
import { ExceptionBoard } from './ExceptionBoard';
import { LiveRecitationMonitor } from './LiveRecitationMonitor';
import { fetchCustodyCorridor } from '../../lib/integrity-server-client';
import { GlobalSynchronizedRound } from '../admin/GlobalSynchronizedRound';
import type { QuestionCustodyCorridorSnapshot } from '../../types';
import { Metric } from '../design-system/Metric';
import { arPlural, AR_NOUNS } from '../../lib/arabic-plural';
import { NativeNav } from '../../native/NativeNavPublisher';
import { overrunningSessions } from '../../lib/session-overrun';

// The alert kind was rendered raw, so an Arabic-first screen printed "review",
// "incident" and "device" in English. It also carried no severity, so a hardware
// blip and an open incident looked the same.
const ALERT_KIND:Record<string,{ar:string;en:string}>={
 incident:{ar:'حادثة',en:'Incident'},
 review:{ar:'مراجعة',en:'Review'},
 device:{ar:'جهاز',en:'Device'},
 overrun:{ar:'جلسة طالت',en:'Long session'},
};

export const CommandCenter: React.FC = () => {
 const s=useAppStore(); const {language,participants:allParticipants,committees:allCommittees,incidents:allIncidents,isOffline,reviewCases:allReviewCases,notifications:allNotifications,devices:allDevices,runSimulation,competition}=s; const ar=language==='ar';
 const participants=useMemo(()=>allParticipants.filter(p=>p.competitionId===competition.id),[allParticipants,competition.id]);
 const committees=useMemo(()=>allCommittees.filter(c=>c.competitionId===competition.id),[allCommittees,competition.id]);
 const incidents=useMemo(()=>allIncidents.filter(i=>i.competitionId===competition.id),[allIncidents,competition.id]);
 const reviewCases=useMemo(()=>allReviewCases.filter(r=>r.competitionId===competition.id),[allReviewCases,competition.id]);
 const notifications=useMemo(()=>allNotifications.filter(n=>n.competitionId===competition.id),[allNotifications,competition.id]);
 const devices=useMemo(()=>allDevices.filter(d=>d.competitionId===competition.id),[allDevices,competition.id]);
 const activeDevices=devices.filter(d=>d.status!=='revoked'&&d.status!=='disabled'); const onlineDevices=activeDevices.filter(d=>d.status==='online').length;
 const [expanded,setExpanded]=useState(false); const [opsTab,setOpsTab]=useState<'pulse'|'live'|'panels'|'insight'>('pulse');
 const opsTabAnchor=useTabAnchor(opsTab); const [insight,setInsight]=useState<'why-delay'|'who-missing'|'system'|'certs'>('why-delay');
 const [corridor,setCorridor]=useState<QuestionCustodyCorridorSnapshot|null>(null);
 useEffect(()=>{let live=true;const id=s.activeSession.secureRuntimeSessionId;if(!id){setCorridor(null);return}const load=()=>void fetchCustodyCorridor(id).then(x=>live&&setCorridor(x)).catch(()=>live&&setCorridor(null));load();const timer=window.setInterval(load,5000);return()=>{live=false;window.clearInterval(timer)}},[s.activeSession.secureRuntimeSessionId]);
 const waiting=participants.filter(p=>p.status==='in_queue').length; const testing=participants.filter(p=>p.status==='in_session').length; const done=participants.filter(p=>p.status==='tested'||p.status==='certified').length;
 const sim=useMemo(()=>runSimulation(committees.length,30),[committees.length,participants.length]);
 /*
  * كل حالةٍ باسمها وموضعها ووقتها.
  *
  * كانت المراجعات تُختصر إلى «مراجعة A-104» بلا سبب ولا لجنة ولا وقت، فثلاث مراجعات
  * تبدو ثلاثة أسطر متطابقة لا يفرّق بينها شيء — ومدير التشغيل لا يستطيع أن يقرّر من
  * سطرٍ كهذا شيئًا. وما يلزم للقرار: ما هي، وأين، ومتى، وكم شدّتها.
  */
 const committeeCode=(id?:string)=>committees.find(c=>c.id===id)?.code||'';
 /* ساعةٌ تتحرك كل نصف دقيقة: جلسةٌ تتجاوز العتبة تظهر وحدها دون أن يعيد أحدٌ تحميل الشاشة. */
 const [nowMs,setNowMs]=useState(()=>Date.now());
 useEffect(()=>{const t=window.setInterval(()=>setNowMs(Date.now()),30_000);return()=>window.clearInterval(t)},[]);
 const overruns=useMemo(()=>overrunningSessions({participants,committees,now:nowMs}),[participants,committees,nowMs]);
 const alerts=[
  ...incidents.filter(i=>i.status!=='resolved').map(i=>({id:i.id,kind:'incident' as const,title:incidentTitle(i,ar),where:ar?INCIDENT_TYPE_ARABIC[i.type]:i.type,at:i.lastOccurredAt||i.reportedAt,severity:i.severity})),
  ...reviewCases.filter(r=>r.status==='pending').map(r=>({id:r.id,kind:'review' as const,title:(()=>{const p=participants.find(x=>x.id===r.participantId);const name=p?(ar?p.fullNameArabic||p.fullName:p.fullName||p.fullNameArabic):(ar?'متسابق':'A participant');return `${name} — ${reviewReasonLabel(r.reason,ar)}`})(),where:committeeCode(r.committeeId),at:undefined,severity:r.severity})),
  ...overruns.map(o=>({id:o.participantId,kind:'overrun' as const,title:ar?`${o.participantCode} — ${arPlural(o.minutes,AR_NOUNS.minute)} في الجلسة`:`${o.participantCode} — ${o.minutes} min in session`,where:o.committeeCode||'',at:o.startedAt,severity:o.minutes>=30?'critical':'moderate'})),
  ...devices.filter(d=>d.status==='offline'||d.status==='degraded').map(d=>({id:d.id,kind:'device' as const,title:d.name,where:d.zone||committeeCode(d.committeeId),at:d.lastSeenAt,severity:d.status==='offline'?'critical':'moderate'})),
 ];
 const elastic=s.elasticityRecommendations.find(x=>x.competitionId===competition.id);
 /* 1450px تترك صفوف «عنوان … زر» ممتدّةً على عرض الشاشة، فيسافر النظر ألف بكسل بين شيئين
   مرتبطين. العرض هنا يطابق بقيّة البوابات (1250) فتبقى العلاقة بين الطرفين مقروءة. */
 const opsNav=[{id:'board',symbol:'exclamationmark.bubble',label:ar?'الاستثناءات':'Exceptions',badge:alerts.length,tab:true},{id:'pulse',symbol:'waveform.path.ecg',label:ar?'النبض':'Pulse',tab:true},{id:'live',symbol:'mic',label:ar?'التلاوة الجارية':'Live recitation',tab:true},{id:'panels',symbol:'rectangle.3.group',label:ar?'اللجان والصحة':'Panels & health',tab:true},{id:'insight',symbol:'chart.bar',label:ar?'الرؤى والطابور':'Insights & queue',group:ar?'المزيد':'More'}];
 return <Spread className="max-w-[1250px] mx-auto px-4 sm:px-6 py-7 space-y-4">
  <NativeNav items={opsNav} active={expanded?opsTab:'board'} onOpen={id=>{if(id==='board'){setExpanded(false);window.scrollTo({top:0})}else{setExpanded(true);setOpsTab(id as typeof opsTab)}}}/>
  <section data-duo="aside" className="mizan-surface p-6 sm:p-8"><div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5"><div className="flex items-center gap-4"><Pictogram icon={alerts.length?AlertTriangle:BadgeCheck} size="lg" tone={alerts.length?'amber':'emerald'}/><div><div className="mizan-kicker">{ar?'مركز العمليات':'MIZAN COMMAND'}</div><h1 className="text-2xl sm:text-4xl font-black mt-1">{alerts.length?(ar?`${arCount(alerts.length,{one:'حالة واحدة تحتاجك',two:'حالتان تحتاجانك',plural:n=>`${n} حالات تحتاجك`,many:n=>`${n} حالة تحتاجك`})}`:`${alerts.length} exception${alerts.length===1?'':'s'} need you`):(ar?'كل شيء يعمل طبيعيًا':'Everything is operating normally')}</h1><p className="text-xs text-[color:var(--muted)] mt-2">{alerts.length?(ar?'الروتين يعمل وحده. ركّز هنا.':'Routine is automated. Focus here.'):(ar?'لا تدخل مطلوب.':'No intervention required.')}</p></div></div><Button variant="outline" onClick={()=>setExpanded(v=>!v)} icon={<ChevronDown className={`w-4 h-4 transition ${expanded?'rotate-180':''}`}/>}>{ar?'التدفق':'Flow'}</Button></div></section>

  <ExceptionBoard items={alerts} ar={ar} severityLabel={v=>uiToken(v,ar)}/>

  <ContinuityRecovery/>

  {s.activeSession.secureRuntimeSessionId&&<section className="mizan-surface px-5 py-4"><div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><div className="text-xs font-black text-[#656a66]">{ar?'عهدة السؤال':'QUESTION CUSTODY'}</div><div className="text-sm font-black mt-1">{ar?'التشغيل يرى الحالة فقط — لا يرى نص السؤال':'Operations see state only — never question plaintext'}</div></div><Badge variant={corridor?.plaintextIncluded===false?'emerald':'amber'}>{ar?'النص غير متاح للتشغيل':'NO PLAINTEXT'}</Badge></div><div className="mt-4 flex gap-2 overflow-x-auto">{(corridor?.questions||[]).map(q=><div key={q.questionIndex} className="min-w-[150px] rounded-2xl bg-[#F5F2EA] px-4 py-3"><div className="text-[11px] text-[#6a6e6a]">{ar?`السؤال ${q.questionIndex+1}`:`Question ${q.questionIndex+1}`}</div><div className="mt-1 text-xs font-black">{ar?(q.state==='SEALED'?'مختوم':q.state==='PRESENCE_VERIFIED'?'الحضور مثبت':q.state==='QUORUM_PENDING'?'بانتظار النصاب':'تم الكشف'):q.state}</div><div className="mt-2 text-[11px] text-[#626864]"><Ratio value={q.approved} of={q.required}/> {ar?'موافقات':'approvals'}</div></div>)}{!corridor&&<div className="text-xs text-[#686e6a] py-2">{ar?'جاري قراءة حالة العهدة من الخادم…':'Reading server custody state…'}</div>}</div></section>}

  {waiting>=3&&<section className="mizan-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"><div className="flex items-center gap-3"><Pictogram icon={UsersRound} size="sm"/><div><div className="font-black text-sm">{ar?'موازنة اللجان':'Committee balance'}</div><div className="text-[13px] text-[color:var(--muted)] mt-1">{elastic?(ar?elastic.reasonArabic:elastic.reasonEnglish):(ar?'تحليل مؤهل ومحكوم بالتعارضات.':'Constraint-aware load analysis.')}</div></div></div>{elastic?.status==='proposed'?<div className="flex gap-2"><Button size="sm" onClick={()=>s.decideCommitteeElasticity(elastic.id,true)}>{ar?'اعتماد':'Approve'}</Button><Button size="sm" variant="outline" onClick={()=>s.decideCommitteeElasticity(elastic.id,false)}>{ar?'رفض':'Dismiss'}</Button></div>:<Button size="sm" variant="outline" onClick={()=>s.recommendCommitteeElasticity()}>{ar?'حلل':'Analyze'}</Button>}</section>}

  {expanded&&<>
   {/* ست كتل كاملة العرض كانت سردًا واحدًا؛ ثلاث نوافذ تشغيلية أوضح من طابور تمرير. */}
   <div role="tablist" ref={opsTabAnchor} aria-label={ar?'أقسام مركز العمليات':'Command center sections'} className="mizan-tabs mz-native-dup">
    {([['pulse',ar?'النبض والمقاييس':'Pulse & metrics'],['live',ar?'التلاوة الجارية':'Live recitation'],['panels',ar?'اللجان والصحة':'Panels & health'],['insight',ar?'الرؤى والطابور':'Insights & queue']] as const).map(([id,label])=><button key={id} type="button" role="tab" aria-selected={opsTab===id} onClick={()=>setOpsTab(id)} className={`mizan-tab ${opsTab===id?'is-active':''}`}>{label}</button>)}
   </div>
   {opsTab==='pulse'&&<>
   <section className="mizan-surface p-4 sm:p-5"><div className="flex items-center justify-between gap-3"><div><div className="mizan-kicker">{ar?'نبض الموقع':'VENUE PULSE'}</div><h2 className="font-extrabold mt-1">{ar?'نبض المكان':'Venue flow'}</h2></div><Badge variant="neutral">{ar?'مجمّع فقط':'Aggregated only'}</Badge></div>{(()=>{const flow:[string,number,string,React.ComponentType<{className?:string}>][]=[['gate',participants.filter(p=>p.status==='checked_in').length,ar?'بوابة':'Gate',DoorOpen],['wait',waiting,ar?'انتظار':'Wait',Clock3],['panels',testing,ar?'لجان':'Panels',Mic2],['review',reviewCases.filter(r=>r.status==='pending').length,ar?'مراجعة':'Review',Scale],['exit',done,ar?'خروج':'Exit',LogOut]];return <DnaStepper className="!mt-5" size="md" flashBadges ariaLabel={ar?'نبض المكان':'Venue flow'} stateText={ar?{done:'فيها متسابقون',pending:'فارغة'}:{done:'occupied',current:'current',pending:'empty',returned:'returned',blocked:'blocked'}} steps={flow.map(([key,n,label,Icon])=>({key,label,state:n>0?'done':'pending',icon:<Icon className="w-4 h-4"/>,badge:n,title:`${label}: ${n}`}))}/>})()}{(()=>{
     /* ذروة الحضور: عدّ أوقات الحضور المسجّلة أصلًا لكل متسابق في هذه الشاشة، حسب الساعة. لا جلب ولا تقدير. */
     /* الساعة بمنطقة المسابقة لا بجهاز العارض؛ إن لم تُضبط المنطقة أو كانت غير صالحة فاحتياطيًا بتوقيت الجهاز. */
     const hourOf=(iso:string)=>{const d=new Date(iso);if(Number.isNaN(d.getTime()))return NaN;if(competition.timezone){try{return Number(new Intl.DateTimeFormat('en-US',{timeZone:competition.timezone,hourCycle:'h23',hour:'numeric'}).format(d))}catch{/* منطقة غير صالحة */}}return d.getHours()};
     const hours=participants.map(p=>p.checkedInAt?hourOf(p.checkedInAt):NaN).filter(h=>Number.isFinite(h));
     if(hours.length<2)return null;
     const lo=Math.min(...hours),hi=Math.max(...hours);
     const cells=Array.from({length:hi-lo+1},(_,i)=>{const h=lo+i;const n=hours.filter(x=>x===h).length;return {key:String(h),value:n,label:`${String(h).padStart(2,'0')}:00 — ${n}`}});
     return <div className="mt-5"><div className="mb-2 flex items-center gap-2 text-sm font-black text-[#3f4642]"><Clock3 className="h-4 w-4" aria-hidden="true"/>{ar?'ذروة الحضور':'Arrival peaks'}<span className="text-xs font-bold text-[#656a66] tabular-nums" dir="ltr">{String(lo).padStart(2,'0')}:00 – {String(hi).padStart(2,'0')}:59</span></div><DnaHeat reveal playKey={`arrivals:${competition.id}`} cells={cells} columns={Math.max(cells.length,24)} ariaLabel={ar?'عدد الحاضرين في كل ساعة':'Check-ins per hour'}/></div>})()}</section>
   <div className="grid grid-cols-2 lg:grid-cols-4 gap-3"><Metric flash icon={UsersRound} value={participants.length} label={ar?'في النظام':'Participants'}/><Metric flash icon={Clock3} value={waiting} label={ar?'ينتظرون':'Waiting'}/><Metric flash icon={Mic2} value={testing} label={ar?'الآن':'Testing'}/><Metric flash icon={BadgeCheck} value={done} label={ar?'مكتمل':'Completed'}/></div>
   </>}
   {opsTab==='live'&&<LiveRecitationMonitor ar={ar} committees={committees} participants={participants}/>}
   {opsTab==='panels'&&<>
   <div className="grid xl:grid-cols-[1.25fr_.75fr] gap-4">
    <section className="mizan-surface p-5 sm:p-6"><div className="flex items-center justify-between mb-5"><div><div className="mizan-kicker">{ar?'اللجان':'COMMITTEES'}</div><h2 className="font-extrabold mt-1">{ar?'الحمل الآن':'Live load'}</h2></div><span className="text-xs text-[color:var(--muted)]">~{sim.averageWaitMinutes}m</span></div><div className="space-y-2">{committees.map(c=>{const q=participants.filter(p=>p.assignedCommitteeId===c.id&&p.status==='in_queue').length;return <div key={c.id} className="grid grid-cols-[44px_1fr_auto] items-center gap-3 rounded-2xl border border-[#e1dfd8] p-3.5"><div className="w-10 h-10 rounded-xl bg-[var(--emerald-soft)] text-[color:var(--emerald)] grid place-items-center font-black text-xs">{c.code}</div><div className="min-w-0"><div className="text-sm font-bold truncate">{bilingualName(c,ar)}</div><div className="mt-2 h-1.5 rounded-full bg-[#eceae4] overflow-hidden"><div className="h-full bg-[var(--emerald-2)] rounded-full transition-[width] duration-500 ease-[var(--ease-brand)] motion-reduce:transition-none" style={{width:`${Math.min(100,(q/8)*100)}%`}}/></div></div><div className="text-end"><div className="text-lg font-black"><DnaFlashValue value={q}/></div><div className="text-xs text-[#666b67]">{ar?'ينتظر':'queue'}</div></div></div>})}</div></section>
    <section className="mizan-surface p-5 sm:p-6"><div className="flex items-center gap-2"><Gauge className="w-5 h-5 text-[var(--emerald-2)]"/><h2 className="font-extrabold">{ar?'النواة':'Core'}</h2></div><div className="mt-4 space-y-2"><Health ar={ar} icon={Server} label={ar?'النواة':'Core'} state={s.persistenceError?'warn':'ok'} note={s.persistenceError?(ar?'الحفظ متعثّر':'Saving failed'):(ar?'الحفظ يعمل':'Saving')}/><Health ar={ar} icon={RadioTower} label={ar?'التوجيه':'Routing'} state={activeDevices.length===0?'unknown':onlineDevices<activeDevices.length?'warn':'ok'} note={activeDevices.length?`${onlineDevices}/${activeDevices.length} ${ar?'جهاز متصل':'devices online'}`:undefined}/><Health ar={ar} icon={Mic2} label={ar?'التحكيم':'Judging'} state={s.emergencyFrozen?'warn':'ok'} note={s.emergencyFrozen?(ar?'مجمّد طارئًا':'Emergency freeze'):(ar?'غير مجمّد':'Not frozen')}/><Health ar={ar} icon={WifiOff} label={ar?'دون إنترنت':'Offline'} state={isOffline?'warn':'ok'} note={isOffline?(ar?'نشط':'active'):(ar?'متصل':'online')}/></div></section>
   </div>
   <HallScreenPublisher/>
   </>}
   {opsTab==='insight'&&<>
   <section className="mizan-surface p-5 sm:p-6"><div className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-[color:var(--emerald-2)]"/><h2 className="font-extrabold">{ar?'ملخص التشغيل':'MIZAN Insight'}</h2></div><div className="flex gap-2 overflow-x-auto mt-4">{([['why-delay',ar?'التأخير':'Delay'],['who-missing',ar?'الغياب':'Missing'],['system',ar?'النظام':'System'],['certs',ar?'الإشعارات':'Notify']] as const).map(([id,label])=><button key={id} onClick={()=>setInsight(id)} className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border ${insight===id?'bg-[var(--emerald)] text-white border-[color:var(--emerald)]':'bg-white border-[#dedcd5] text-[#68716b]'}`}>{label}</button>)}</div><div className="mt-4 rounded-2xl bg-[#f3f1eb] p-4 text-sm font-semibold leading-7">{insight==='why-delay'?(ar?`أبطأ لجنة: ${[...committees].sort((a,b)=>b.averageSessionMinutes-a.averageSessionMinutes)[0]?.code||'—'} · ${[...committees].sort((a,b)=>b.averageSessionMinutes-a.averageSessionMinutes)[0]?.averageSessionMinutes||0} د.`:`Slowest: ${[...committees].sort((a,b)=>b.averageSessionMinutes-a.averageSessionMinutes)[0]?.code||'—'} · ${[...committees].sort((a,b)=>b.averageSessionMinutes-a.averageSessionMinutes)[0]?.averageSessionMinutes||0}m.`):insight==='who-missing'?(ar?`${participants.filter(p=>!p.checkedInAt&&['approved','submitted','under_review'].includes(p.status)).length} لم يصلوا.`:`${participants.filter(p=>!p.checkedInAt&&['approved','submitted','under_review'].includes(p.status)).length} have not arrived.`):insight==='system'?(ar?`${devices.filter(d=>d.status==='online').length}/${arPlural(devices.length, AR_NOUNS.device)} · ${isOffline?'محلي':'متصل'}.`:`${devices.filter(d=>d.status==='online').length}/${devices.length} devices · ${isOffline?'local':'connected'}.`):(ar?`${notifications.filter(n=>n.status==='failed').length} متعثر.`:`${notifications.filter(n=>n.status==='failed').length} failed.`)}</div></section>
   <WaveDistribution/>
   <DayRetrospective/>
   <QueueJustice/>
   <GlobalSynchronizedRound/>
   </>}
  </>}
 </Spread>
}
const Health=({icon:Icon,label,state,note,ar}:{icon:React.ComponentType<{className?:string}>;label:string;state:'ok'|'warn'|'unknown';note?:string;ar:boolean})=><div className="rounded-xl bg-[var(--canvas)] border border-[var(--line)] p-3 flex items-center gap-3"><DnaIconTile icon={<Icon className="w-4 h-4"/>} size="sm" tone={state==='ok'?'accent':state==='warn'?'danger':'neutral'}/><div><div className="text-xs font-bold">{label}</div><div className="text-xs text-[var(--muted)] mt-0.5">{note||(state==='unknown'?(ar?'بانتظار الفحص':'Awaiting check'):state==='warn'?(ar?'يحتاج انتباه':'Needs attention'):(ar?'يعمل':'Working'))}</div></div></div>;
