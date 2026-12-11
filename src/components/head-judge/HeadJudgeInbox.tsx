import { Spread } from '../layout/Spread';
import { ConflictOfInterestPanel } from '../admin/GovernancePanels';
import React, { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Bot, Check, FileCheck2, Gavel, Headphones, LockKeyhole, ShieldCheck, X, Activity, Scale } from 'lucide-react';
import { useAppStore } from '../../lib/store';
import { getCompetitionPolicy } from '../../lib/competition-config';
import { reviewReasonLabel, sealFailureLabel, uiToken } from '../../lib/ui-language';
import { Badge } from '../design-system/Badge';
import { Ratio } from '../design-system/Ratio';
import { Button } from '../design-system/Button';
import { AudioWaveform } from '../design-system/AudioWaveform';
import { ContinuityRecovery } from '../operations/ContinuityRecovery';

import { EmergencyQuestionAuthorization } from '../admin/EmergencyQuestionAuthorization';
import { JudgeDriftMonitor } from './JudgeDriftMonitor';
import { MutashabihatHint } from './MutashabihatHint';
import { JudgeCalibrationPanel, type JudgeCalibrationRow, type RankScenarioRow } from './JudgeCalibrationPanel';
import { fetchJudgeCalibration, measureJudgingReliability, type ReliabilityReport } from '../../lib/judge-calibration-client';
import { ReliabilityPanel } from './ReliabilityPanel';
import { ScaleTendencyChart } from './ScaleTendencyChart';
import { dualSealActive } from '../admin/ResultsDialogs';
import { secondsLabel } from '../../lib/display-ids';
import { NativeNav } from '../../native/NativeNavPublisher';
type Tab='reviews'|'appeals'|'panel'|'seal'|'conflicts';
// Severity was printed raw — "medium", "low" — inside an Arabic triage list, and
// only two of the three levels were ever distinguished by tone.
const SEVERITY:Record<string,{ar:string;en:string}>={
 high:{ar:'عالية',en:'High'},
 medium:{ar:'متوسطة',en:'Medium'},
 low:{ar:'منخفضة',en:'Low'},
};

export const HeadJudgeInbox: React.FC = () => {
 const store=useAppStore(); const {language,reviewCases,appeals,competition,sealApprovals}=store; const ar=language==='ar'; const policy=getCompetitionPolicy(competition);
 const pending=reviewCases.filter(r=>r.status==='pending'); const pendingAppeals=appeals.filter(a=>a.status==='submitted'||a.status==='under_review'); const [tab,setTab]=useState<Tab>('reviews');
 const [selected,setSelected]=useState(pending[0]?.id||''); const [note,setNote]=useState(''); const current=reviewCases.find(r=>r.id===selected)||pending[0];
 const [appealId,setAppealId]=useState(pendingAppeals[0]?.id||''); const [appealNote,setAppealNote]=useState(''); const [delta,setDelta]=useState(0); const currentAppeal=appeals.find(a=>a.id===appealId)||pendingAppeals[0]; const scoreRange=currentAppeal?store.appealScoreRange(currentAppeal.id):null; const noteReady=appealNote.trim().length>=3; const deltaOutOfRange=!!scoreRange&&delta!==0&&(scoreRange.current+delta<0||scoreRange.current+delta>scoreRange.max+1e-9);
 const approvals=new Set(sealApprovals.map(a=>a.actorId)).size; const guardian=store.getIntegrityAnalytics(); const guardianAttention=guardian.filter(x=>x.attention);
 const canSeal=reviewCases.every(r=>r.status!=='pending')&&appeals.every(a=>a.status!=='submitted'&&a.status!=='under_review')&&store.results.length>0;
 const alreadyApproved=sealApprovals.some(a=>a.actorId===store.currentUser.id);
 /* Calibration compares each judge with the peers who scored the same participant, so a
    difference in ruler shows up as a difference in ruler rather than as a difference between
    participants. The maths runs server-side behind the head-judge role — the panel simply stays
    hidden for anyone not entitled to see it. Advisory only: nothing here edits a score. */
 const [calibration,setCalibration]=useState<{judges:JudgeCalibrationRow[];scenario:RankScenarioRow[]}>({judges:[],scenario:[]});
 const [reliability,setReliability]=useState<ReliabilityReport|null>(null);
 /* رفض الختم يجب أن يُقال. زرٌّ يُضغط فلا يقع شيء ولا يُشرح سببه أسوأ من زرٍّ معطّل. */
 const [sealNote,setSealNote]=useState('');
 /* الختم نداءٌ إلى الخادم: بلا حارس انشغال يُضغط الزر مرتين فتُرسل موافقتان من جهاز واحد. */
 const [sealBusy,setSealBusy]=useState(false);
 const approveSeal=async()=>{setSealBusy(true);setSealNote('');try{const out=await store.sealResults() as {sealed?:boolean;reason?:string;message?:string;approvals?:number};
  /* النجاح يُقال كما يُقال الرفض: كان الختم يقع فلا يتغيّر في الصندوق إلا زرٌّ رمادي. */
  setSealNote(out?.sealed?(ar?`خُتمت النتائج (${store.results.length}). صار النشر بيد إدارة المسابقة.`:`Results sealed (${store.results.length}). Publication now rests with the competition admin.`):out?.reason==='independent_quorum_required'?(ar?`سُجّل اعتمادك (${out.approvals||1}/2) — ينتظر اعتماد إدارة المسابقة.`:`Approval recorded (${out.approvals||1}/2) — awaiting the competition admin.`):sealFailureLabel(out,ar))}finally{setSealBusy(false)}};
 const dual=dualSealActive(store); const sealedCount=store.results.filter(r=>r.status==='sealed'||r.status==='published').length; const blockers=pending.length+pendingAppeals.length;
 useEffect(()=>{let live=true;
  const observations=store.judgeSubmissions.flatMap(sub=>Object.entries(sub.criterionScores||{}).map(([criterionId,score])=>({
   judgeId:sub.judgeId,judgeName:sub.judgeName,sessionId:sub.sessionId,participantId:sub.participantId||sub.sessionId,criterionId,score:Number(score),
  }))).filter(o=>Number.isFinite(o.score));
  if(observations.length<6){setCalibration({judges:[],scenario:[]});return}
  void fetchJudgeCalibration(observations).then(r=>{if(live&&r)setCalibration(r)});
  return()=>{live=false}},[store.judgeSubmissions]);

 /*
  * موثوقية التحكيم تُقاس من حكمين مستقلّين على الجلسة نفسها. لا يُفتعل زوجٌ حين لا يوجد:
  * جلسة حكمها محكّم واحد لا تُنتج قياسًا، واللوحة تغيب بدل أن تعرض رقمًا بلا سند.
  */
 useEffect(()=>{let live=true;
  const byId=new Map<string,typeof store.judgeSubmissions>();
  for(const x of store.judgeSubmissions){const k=x.sessionId;byId.set(k,[...(byId.get(k)||[]),x])}
  const assignments:any[]=[],originals:any[]=[],reviews:any[]=[];
  for(const [sessionId,subs] of byId){
   if(subs.length<2)continue;
   const [first,second]=[...subs].sort((a,b)=>String(a.submittedAt||'').localeCompare(String(b.submittedAt||'')));
   assignments.push({sessionId,participantId:first.participantId||'',reviewerId:second.judgeId,originalJudgeId:first.judgeId,assignedAt:''});
   originals.push({sessionId,participantId:first.participantId||'',judgeId:first.judgeId,submittedAt:first.submittedAt||'',totalScore:first.totalScore,criterionScores:first.criterionScores});
   reviews.push({sessionId,participantId:second.participantId||'',judgeId:second.judgeId,submittedAt:second.submittedAt||'',totalScore:second.totalScore,criterionScores:second.criterionScores});
  }
  if(!assignments.length){setReliability(null);return}
  void measureJudgingReliability({assignments,originals,reviews,criteria:(store.competition.ruleSet?.criteria||[]).map(c=>({id:c.id,maxScore:c.maxScore}))}).then(r=>{if(live)setReliability(r)});
  return()=>{live=false}},[store.judgeSubmissions]);
 return <Spread className="mz-hj max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-5">
  <div data-duo="aside" className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"><div><div className="mizan-kicker">{ar?'رئيس التحكيم':'HEAD JUDGE'}</div><h1 className="text-3xl sm:text-4xl font-black mt-1">{ar?'القرار البشري في الحالات المهمة':'Human decision where it matters'}</h1><p className="text-sm text-[color:var(--muted)] mt-2">{ar?'لا تراجع الطبيعي. النظام يجلب لك الاختلاف، الاعتراض، واعتماد الختم فقط.':'Routine stays out of the way; you receive discrepancies, appeals and seal approval only.'}</p></div><div className="flex gap-2"><Badge variant={pending.length?'amber':'emerald'}>{pending.length} {ar?'مراجعة':'reviews'}</Badge><Badge variant={pendingAppeals.length?'amber':'neutral'}>{pendingAppeals.length} {ar?'اعتراض':'appeals'}</Badge></div></div>
  {store.continuityIncidents.some(x=>x.status!=='RESOLVED')&&<ContinuityRecovery data-duo="aside"/>}
  {/* الأقسام كانت مكدّسة كلها ظاهرة: أربعة أقسام وخمسة رسوم قبل أن يصل رئيس التحكيم إلى عمله.
      صارت خلف تبويب واحد أعلى الشاشة، ويبقى بلاغ الاستمرارية وحده فوق التبويب لأنه حادث جارٍ. */}
  <NativeNav items={[{id:'reviews',symbol:'checklist',label:ar?'المراجعات':'Reviews',badge:pending.length,tab:true},{id:'appeals',symbol:'doc.text.magnifyingglass',label:ar?'الاعتراضات':'Appeals',badge:pendingAppeals.length,tab:true},{id:'seal',symbol:'lock.shield',label:ar?'الختم والطوارئ':'Seal & emergency',tab:true},{id:'panel',symbol:'waveform.path.ecg',label:ar?'حالة اللجنة':'Panel health',group:ar?'المزيد':'More'},{id:'conflicts',symbol:'scale.3d',label:ar?'تضارب المصالح':'Conflicts',group:ar?'المزيد':'More',badge:store.conflictCases.filter(c=>c.competitionId===competition.id&&c.status==='open').length}]} active={tab} onOpen={id=>setTab(id as Tab)}/>
  <div data-duo="aside" className="mizan-tabs mz-bp-tabgrid mz-native-dup" role="tablist"><TabButton active={tab==='reviews'} onClick={()=>setTab('reviews')} icon={Gavel} label={ar?'مراجعات التحكيم':'Judging reviews'} count={pending.length}/><TabButton active={tab==='appeals'} onClick={()=>setTab('appeals')} icon={FileCheck2} label={ar?'الاعتراضات':'Appeals'} count={pendingAppeals.length}/><TabButton active={tab==='panel'} onClick={()=>setTab('panel')} icon={Activity} label={ar?'حالة اللجنة':'Panel health'} count={0}/><TabButton active={tab==='seal'} onClick={()=>setTab('seal')} icon={LockKeyhole} label={ar?'الختم والطوارئ':'Seal & emergency'} count={0}/><TabButton active={tab==='conflicts'} onClick={()=>setTab('conflicts')} icon={Scale} label={ar?'تضارب المصالح':'Conflicts'} count={store.conflictCases.filter(c=>c.competitionId===competition.id&&c.status==='open').length}/></div>
  {tab==='conflicts'&&<div className="mizan-surface p-5"><ConflictOfInterestPanel mode="review"/></div>}
  {tab==='panel'&&<>
  <ReliabilityPanel data={reliability} ar={ar}/>
  <JudgeCalibrationPanel judges={calibration.judges} scenario={calibration.scenario} ar={ar}/>
  <JudgeDriftMonitor/>
  </>}
  {tab==='seal'&&<>
  <EmergencyQuestionAuthorization/>
  {guardianAttention.length>0&&<ScaleTendencyChart rows={guardianAttention} ar={ar} committeeCodeOf={id=>store.committees.find(c=>c.id===id)?.code||''}/>}
  <div className="mizan-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="w-10 h-10 rounded-xl bg-[var(--emerald-soft)] text-[color:var(--emerald)] grid place-items-center"><LockKeyhole className="w-5 h-5"/></span><div><div className="text-sm font-black">{ar?'اعتماد ختم النتائج':'Result seal approval'}</div><div className="text-[13px] text-[color:var(--muted)] mt-1">{dual?<>{/* «2/1 اعتمادات» تنقلب في العربية فتُقرأ اعتمادين من واحد. */}<Ratio value={approvals} of={2}/>{ar?' اعتمادات مستقلة':' independent approvals'}</>:(ar?'لجان محكّمٍ واحد: يقع الختم باعتمادك، وينشر غيرك':'Single-judge panels: your approval seals; someone else publishes')}{' · '}<Ratio value={sealedCount} of={store.results.length}/>{ar?' مختومة':' sealed'}{blockers>0&&<span className="block text-[#8a6536]">{ar?`يُتاح بعد حسم ${blockers} من المراجعات والاعتراضات المعلّقة.`:`Available after ${blockers} pending reviews/appeals are resolved.`}</span>}</div>{store.results.length>0&&<div className="mt-2 h-1.5 w-full rounded-full bg-[#ebe9e2]"><div className="h-1.5 rounded-full bg-[var(--emerald-2)]" style={{width:`${Math.min(100,Math.round(sealedCount/store.results.length*100))}%`}}/></div>}</div></div><Button size="sm" variant={alreadyApproved?'secondary':'outline'} disabled={!canSeal||alreadyApproved||sealBusy} onClick={()=>void approveSeal()} icon={alreadyApproved?<BadgeCheck className="w-4 h-4"/>:<LockKeyhole className="w-4 h-4"/>}>{sealBusy?(ar?'جارٍ الاعتماد…':'Approving…'):alreadyApproved?(ar?'تم اعتمادي':'Approved'):(ar?'أعتمد الختم':'Approve seal')}</Button></div>
  {sealNote&&<p role="status" className={`rounded-2xl px-4 py-3 text-[13px] font-bold leading-5 ${sealedCount===store.results.length&&store.results.length?'bg-[var(--emerald-soft)] text-[color:var(--emerald)]':'bg-[#F5EDE2] text-[#7a5a2f]'}`}>{sealNote}</p>}
  </>}
  {tab==='reviews'&&(!current?<ClearState ar={ar} textAr="لا توجد مراجعات تحكيم معلقة" textEn="No judging reviews are pending"/>:<div className="mz-hj-work grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4">
   <aside className="mz-hj-list mz-bp-inbox mizan-surface p-2 h-fit flex items-stretch gap-1 overflow-x-auto lg:block mizan-fade-end"><div className="px-3 py-3 text-[13px] font-black text-[#666a67] shrink-0 self-center lg:self-auto">{ar?'الوارد':'INBOX'}</div>{pending.map(r=><button key={r.id} onClick={()=>{setSelected(r.id);setNote('')}} className={`w-[72vw] max-w-64 shrink-0 lg:w-full lg:shrink text-start rounded-xl p-3 lg:mb-1 transition ${current.id===r.id?'bg-[var(--emerald-soft)]':'hover:bg-[#f2f0ea]'}`}><div className="flex items-center justify-between"><span className="text-sm font-black">{r.participantCode}</span><Badge variant={r.severity==='high'?'rose':r.severity==='medium'?'amber':'neutral'}>{SEVERITY[r.severity]?.[ar?'ar':'en']||r.severity}</Badge></div><div className="text-[13px] text-[color:var(--muted)] mt-1 break-words lg:truncate">{reviewReasonLabel(r.reason,ar)}</div></button>)}</aside>
   <section key={current.id} className="mz-hj-detail mizan-surface p-5 sm:p-7"><div className="flex items-start justify-between gap-4 pb-5 border-b border-[#e5e3dc]"><div><div className="flex items-center gap-2"><Badge variant="neutral" dot={false}>{current.participantCode}</Badge><Badge variant={current.reason==='ai_high_confidence_alert'?'amber':'neutral'}>{reviewReasonLabel(current.reason,ar)}</Badge></div><h2 className="text-xl font-black mt-3">{ar?'المقطع المطلوب مراجعته':'Focused review clip'}</h2><p className="text-xs text-[color:var(--muted)] mt-1">{secondsLabel(current.timestampSec,ar)} · {current.details}</p></div><ShieldCheck className="w-6 h-6 text-[color:var(--emerald-2)]"/></div><div className="py-6"><div className="rounded-2xl bg-[#17221e] p-5 text-white"><div className="flex items-center gap-3 mb-4"><span className="w-10 h-10 rounded-xl bg-white/10 grid place-items-center"><Headphones className="w-5 h-5"/></span><div><div className="text-sm font-black">{ar?'السياق القريب':'Focused context'}</div><div className="text-xs text-white/65">{ar?'التسجيل الكامل يبقى متاحًا وفق سياسة الاحتفاظ':'Full recording remains available under retention policy'}</div></div></div>{current.audioClipUrl?<AudioWaveform active={false} height={42}/>:<div role="img" aria-label={ar?'شكل الموجة: لا يوجد مقطع صوتي محمَّل':'Waveform: no audio clip loaded'}><AudioWaveform active={false} height={42}/><div className="mt-1 text-center text-[11px] font-bold text-white/70">{ar?'لا يوجد مقطع صوتي محمَّل':'No audio clip loaded'}</div></div>}</div></div>{current.reason==='ai_high_confidence_alert'&&<div className="rounded-xl bg-[var(--amber-soft)] text-[#70542f] p-3 text-xs flex gap-2"><Bot className="w-4 h-4 shrink-0"/><span>{ar?'إشارة آلية مساندة فقط. لا يوجد خصم تلقائي.':'Assistive AI observation only. No automatic deduction.'}</span></div>}<MutashabihatHint sessionId={current.sessionId} ar={ar}/><textarea aria-label={ar?'ملاحظة القرار':'Decision note'} value={note} onChange={e=>setNote(e.target.value)} placeholder={ar?'ملاحظة مختصرة — اختيارية':'Short note — optional'} className="mizan-textarea mt-5 min-h-24 resize-none text-sm"/><div className="mt-4 flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={()=>store.resolveReviewCase(current.id,'dismissed',note)} icon={<X className="w-4 h-4"/>}>{ar?'استبعاد':'Dismiss'}</Button><Button onClick={()=>store.resolveReviewCase(current.id,'confirmed',note)} icon={<Check className="w-4 h-4"/>}>{ar?'تأكيد الملاحظة':'Confirm review finding'}</Button></div></section>
  </div>)}
  {tab==='appeals'&&(!currentAppeal?<ClearState ar={ar} textAr="لا توجد اعتراضات معلقة" textEn="No appeals are pending"/>:<div className="mz-hj-work grid lg:grid-cols-[300px_1fr] gap-4"><aside className="mz-hj-list mizan-surface p-2 h-fit flex items-stretch gap-1 overflow-x-auto lg:block mizan-fade-end"><div className="px-3 py-3 text-[13px] font-black text-[#666a67] shrink-0 self-center lg:self-auto">{ar?'الاعتراضات':'APPEALS'}</div>{pendingAppeals.map(a=><button key={a.id} onClick={()=>{setAppealId(a.id);setAppealNote('');setDelta(0)}} className={`w-[72vw] max-w-64 shrink-0 lg:w-full lg:shrink text-start rounded-xl p-3 lg:mb-1 ${currentAppeal.id===a.id?'bg-[var(--emerald-soft)]':'hover:bg-[#f2f0ea]'}`}><div className="text-sm font-black">{a.participantCode}</div><div className="text-[13px] text-[color:var(--muted)] mt-1">{uiToken(a.grounds,ar)}</div><div className="mt-1.5 text-[11px] font-bold text-[color:var(--muted)]">{uiToken(a.status,ar)}</div></button>)}</aside><section key={currentAppeal.id} className="mz-hj-detail mizan-surface p-5 sm:p-7"><div className="flex flex-wrap items-center gap-2"><Badge variant="neutral" dot={false}>{currentAppeal.participantCode}</Badge><Badge variant="amber">{uiToken(currentAppeal.grounds,ar)}</Badge></div><h2 className="text-xl font-black mt-2">{ar?'اعتراض وفق لائحة المسابقة':'Appeal under competition policy'}</h2><p className="text-sm text-[#666e69] mt-4 leading-7">{currentAppeal.reasonText}</p><div className="mt-5 grid sm:grid-cols-[1fr_160px] gap-3"><label className="block"><span className="block text-xs font-bold text-[#5f6661] mb-2">{ar?'قرار وتعليل مختصر':'Decision note'}</span><textarea value={appealNote} onChange={e=>setAppealNote(e.target.value)} className="mizan-textarea min-h-28 text-sm resize-none" placeholder={ar?'اكتب القرار وسببه…':'Write the decision and why…'}/></label>{policy.appeals.allowScoreChange&&<label><span className="block text-xs font-bold text-[#5f6661] mb-2">{ar?'تعديل الدرجة':'Score delta'}</span><input type="number" step="0.25" min={scoreRange?-scoreRange.current:undefined} max={scoreRange?scoreRange.max-scoreRange.current:undefined} value={delta} onChange={e=>setDelta(Number(e.target.value))} aria-invalid={deltaOutOfRange||undefined} className="mizan-input text-sm"/><span className="block text-xs text-[#696e6b] mt-2">{scoreRange?(ar?`الدرجة الحالية ${scoreRange.current} من ${scoreRange.max}. `:`Current score ${scoreRange.current} of ${scoreRange.max}. `):''}{ar?'لا يطبق إذا كانت النتيجة مختومة':'Cannot mutate a sealed result'}</span>{deltaOutOfRange&&<span role="alert" className="block text-xs font-bold text-[color:var(--danger)] mt-1">{ar?'التعديل يُخرج الدرجة عن المدى المسموح.':'The adjustment would take the score outside its allowed range.'}</span>}</label>}</div>{!noteReady&&<p className="mt-3 text-xs font-bold text-[color:var(--muted)]">{ar?'اكتب القرار وسببه ليُفتح القبول والرفض — يُحفظ التعليل في سجل الاعتراض.':'Write the decision and its reason to enable Accept and Reject — it is kept on the appeal record.'}</p>}<div className="mt-4 flex justify-end gap-2"><Button variant="outline" disabled={!noteReady} onClick={()=>store.resolveAppeal(currentAppeal.id,false,appealNote.trim(),0)}>{ar?'رفض':'Reject'}</Button><Button disabled={!noteReady||deltaOutOfRange} onClick={()=>store.resolveAppeal(currentAppeal.id,true,appealNote.trim(),delta)}>{ar?'قبول':'Accept'}</Button></div></section></div>)}
 </Spread>;
};
const TabButton=({active,onClick,icon:Icon,label,count}:{active:boolean;onClick:()=>void;icon:React.ComponentType<{className?:string}>;label:string;count:number})=><button type="button" role="tab" aria-selected={active} onClick={onClick} className={`mizan-tab ${active?'is-active':''}`}><Icon className="w-4 h-4"/>{label}{count>0&&<span className={`ms-1 rounded-full px-1.5 py-0.5 text-xs ${active?'bg-white/15':'bg-[#efede7] text-[#59615c]'}`}>{count}</span>}</button>;
const ClearState=({ar,textAr,textEn}:{ar:boolean;textAr:string;textEn:string})=><div className="mizan-surface p-14 text-center"><BadgeCheck className="w-8 h-8 text-[color:var(--emerald-2)] mx-auto"/><h2 className="font-black mt-3">{ar?textAr:textEn}</h2></div>;
