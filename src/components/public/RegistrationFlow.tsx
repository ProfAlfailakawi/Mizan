import { DateInput } from '../design-system/DateInput';
import React, { useEffect, useMemo, useState } from 'react';
import { DnaStepper } from '../dna/DnaKit';
import { ArrowLeft, ArrowRight, BadgeCheck, Check, ChevronDown, FileCheck2, UserRound } from 'lucide-react';
import { useAppStore, IS_DEMO_SESSION } from '../../lib/store';
import { getCompetitionPolicy } from '../../lib/competition-config';
import { Button } from '../design-system/Button';
import { normalizeFieldValue, isValidEmail } from '../../lib/input-normalize';
import { searchCountries, countryStoredValue } from '../../lib/countries';
import {bilingualName,  localizedCountry } from '../../lib/ui-language';
import type { Participant } from '../../types';
import { describeScope } from '../../lib/quran-scope';
import { categoryScopeOf } from '../../lib/scope-engine';
import { isFieldVisible, isFieldRequired, validateAnswers, type Answers } from '../../lib/registration-form';
import type { RegistrationFieldDefinition } from '../../types';
import { pl, plf, publicLocale, usePublicLocale } from '../../lib/public-i18n';
import { PublicLanguageSwitcher } from './PublicLanguageSwitcher';
import { hapticError, hapticSuccess } from '../../lib/nativeHaptics';

const hashParam=(name:string)=>{if(typeof window==='undefined')return '';const raw=window.location.hash.split('?')[1]||'';return new URLSearchParams(raw).get(name)||''};

export const RegistrationFlow: React.FC<{onSuccess?:(participant:Participant)=>void;localPreview?:boolean}> = ({onSuccess,localPreview=false}) => {
 const store=useAppStore(); const {language,competition}=store; const {arabicData:ar}=usePublicLocale(language); const policy=getCompetitionPolicy(competition);
 const [step,setStep]=useState(0); const [submitted,setSubmitted]=useState<any>(null); const [submitting,setSubmitting]=useState(false); const [submitError,setSubmitError]=useState(''); const [rateLimitWait,setRateLimitWait]=useState(0); const [legalDocuments,setLegalDocuments]=useState<Record<string,ConsentDocument>|null>(null); const [termsAccepted,setTermsAccepted]=useState(false); const [privacyAccepted,setPrivacyAccepted]=useState(false); const [audioAccepted,setAudioAccepted]=useState(false); const [aiProcessingAccepted,setAiProcessingAccepted]=useState(false); const [guardianAccepted,setGuardianAccepted]=useState(false); const [guardianName,setGuardianName]=useState('');
 useEffect(()=>{
   if(rateLimitWait<=0)return;
   const timer=window.setInterval(()=>{
     setRateLimitWait(w=>{
       if(w<=1){setSubmitError('');return 0;}
       return w-1;
     });
   },1000);
   return()=>window.clearInterval(timer);
 },[rateLimitWait]);
 /* الوثيقتان تُقرآن من المسار العام نفسه الذي يُسجَّل منه، فلا تفترق المعروضةُ عن المكتوبة. */
 useEffect(()=>{let cancelled=false;if(!competition.id)return;
  void (async()=>{try{const response=await fetch(`/api/public/competitions/${encodeURIComponent(competition.id)}`);if(!response.ok)return;const payload=await response.json();if(!cancelled&&payload?.legal)setLegalDocuments(payload.legal)}catch{/* العرضُ بلا ناشرٍ أهونُ من عرضِ ناشرٍ مخترَع */}})();
  return()=>{cancelled=true}},[competition.id]);
 const requestedCategory=hashParam('category');
 /* مسودة على هذا الجهاز: تُحفظ تلقائيًا وتُستعاد عند العودة، وتُمحى بعد الإرسال. لا تُرسَل إلى أي خادم. */
 const draftKey=`mizan.registration-draft.${competition.id}`;
 const readDraft=()=>{try{const raw=window.localStorage.getItem(draftKey);return raw?JSON.parse(raw):null}catch{return null}};
 const [custom,setCustom]=useState<Answers>(()=>readDraft()?.custom||{});
 const [draftRestored]=useState(()=>!!readDraft());
 const initialCategory=competition.categories.find(c=>c.id===requestedCategory)||competition.categories[0];
 const [form,setForm]=useState(()=>({fullNameArabic:'',fullName:'',email:'',phone:'',country:'Kuwait (الكويت)',nationality:'كويتي',nationalIdOrPassport:'',dateOfBirth:'',gender:'male' as 'male'|'female',categoryId:initialCategory?.id||'',riwaya:'',...(readDraft()?.form||{})}));
 useEffect(()=>{if(submitted)return;const t=window.setTimeout(()=>{try{window.localStorage.setItem(draftKey,JSON.stringify({form,custom,savedAt:new Date().toISOString()}))}catch{/* التخزين المحلي غير متاح: النموذج يعمل بلا مسودة */}},600);return()=>window.clearTimeout(t)},[form,custom,submitted,draftKey]);

 useEffect(()=>{
  // App يحمل الإسقاط المنشور في المسارات العامة. لا نطلب latest من داخل النموذج ولا
  // نستبدل الفئات أثناء تعبئة الطالب. إعادة الجلب هنا مسموحة فقط لمعاينة محلية صريحة.
  if(!localPreview||competition.categories?.length||competition.id==='comp-pending-setup')return;
  void store.loadPublicCompetition(competition.id);
 },[localPreview,competition.id,competition.categories?.length]);

 useEffect(()=>{
  const categories=competition.categories||[];
  const currentIsValid=categories.some(c=>c.id===form.categoryId);
  if(!categories.length){
   if(form.categoryId)setForm(f=>({...f,categoryId:''}));
   return;
  }
  // لا نُبقي معرّف فئة من نسخة قديمة إذا وصلت نسخة منشورة مختلفة للمسابقة.
  if(!currentIsValid){
   const cat=categories.find(c=>c.id===requestedCategory)||categories[0];
   setForm(f=>({...f,categoryId:cat.id,riwaya:''}));
  }
 },[competition.id,competition.categories,requestedCategory,form.categoryId]);
 const category=competition.categories.find(c=>c.id===form.categoryId); const age=Math.floor((Date.now()-new Date(form.dateOfBirth).getTime())/31557600000); const minor=Number.isFinite(age)&&age<18; const guardianRequired=minor&&policy.registration.requireGuardianForMinors;
 const consentClauses={terms:'أوافق على شروط المشاركة',privacy:'أوافق على سياسة الخصوصية',assistiveAi:'أوافق اختياريًا على المعالجة التقنية المساندة عند تفعيلها. رفضها لا يمنع إرسال الطلب.'};
 const requiredConsentsAccepted=termsAccepted&&privacyAccepted&&(!policy.judging.requireAudioRecording||audioAccepted);
 /* النطاق مصدره الفئة وحدها. المتسابق لا يعيد اختيار نطاق سبق أن حددته الجهة. */
 const categoryReading=String(category?.riwaya||'').trim();
 /* قد تُفتح الفئة على أكثر من رواية؛ الاختيار يبقى صريحًا ومن داخل القائمة المعلنة. */
 const allowedReadings=Array.from(new Set([categoryReading,...((category?.allowedRiwayat||[]).map(x=>String(x||'').trim()))].filter(Boolean)));
 const readingOk=!!category&&allowedReadings.includes(form.riwaya.trim());
 const steps=[{ar:'بياناتي',en:'Profile'},{ar:'مشاركتي',en:'Entry'},{ar:'مراجعة',en:'Review'}];
 const reviewStep=steps.length-1;
 const fieldValue=(id:string)=>({fullNameArabic:form.fullNameArabic,fullName:form.fullName,email:form.email,phone:form.phone,country:form.country,nationality:form.nationality,dateOfBirth:form.dateOfBirth,gender:form.gender,identity:form.nationalIdOrPassport} as Record<string,string>)[id]??'';
 const now=new Date();
 const answers:Answers={...custom,fullNameArabic:form.fullNameArabic,fullName:form.fullName,email:form.email,phone:form.phone,country:form.country,nationality:form.nationality,dateOfBirth:form.dateOfBirth,gender:form.gender,identity:form.nationalIdOrPassport};
 const shownFields=policy.registration.fields.filter(f=>isFieldVisible(f,answers,now));
 const customErrors=validateAnswers(policy.registration.fields.filter(f=>f.custom),answers,now);
 const requiredProfileFields=shownFields.filter(f=>!f.custom&&isFieldRequired(f,answers,now));
 // البريد (إن كان ظاهرًا وله قيمة) لا يُقبل إلا بصيغة صحيحة قبل المتابعة.
 const emailField=policy.registration.fields.find(f=>f.visible&&f.type==='email');
 const emailOk=!emailField||(!emailField.required&&!form.email.trim())||isValidEmail(form.email);
 const canNext=step===0?(requiredProfileFields.every(f=>String(fieldValue(f.id)).trim().length>0)&&emailOk&&customErrors.length===0):step===1?readingOk:true;
  const submit=async()=>{
    if(submitting||rateLimitWait>0||!requiredConsentsAccepted||!readingOk||(guardianRequired&&(!guardianAccepted||!guardianName.trim())))return;
    setSubmitting(true);
    setSubmitError('');
    try{
      /* البيئة التجريبية لا ترسل شيئًا إلى أي خادم: يُعرض إيصال الاستلام بمفتاحٍ توضيحي فقط، ولا يُنشأ متسابق. */
      if(IS_DEMO_SESSION){
        try{window.localStorage.removeItem(draftKey)}catch{/* لا شيء */}
        const here=`${window.location.origin}${window.location.pathname}`;
        setSubmitted({id:'prt-demo-registration',code:'D-2027',status:'approved',journeyAccessToken:'demo-journey-key',guardianAccessToken:'demo-guardian-key',journeyUrl:`${here}#journey?comp=${encodeURIComponent(competition.id)}&key=demo-journey-key`,guardianUrl:`${here}#guardian?comp=${encodeURIComponent(competition.id)}&key=demo-guardian-key`} as any);
        return;
      }
      const response=await fetch(`/api/public/competitions/${encodeURIComponent(competition.id)}/register`,{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({...form,customAnswers:custom,guardianName,website:'',consents:{terms:termsAccepted,privacy:privacyAccepted,guardian:guardianRequired?guardianAccepted:false,audioRecording:policy.judging.requireAudioRecording?audioAccepted:false,aiProcessing:policy.privacy.allowAiProcessing?aiProcessingAccepted:false}})
      });
      const body=await response.json().catch(()=>({}));
      if(!response.ok){
        if(response.status===429||body.code==='RATE_LIMITED'){
          const retryAfter=response.headers.get('Retry-After');
          const waitSec=retryAfter?Math.max(1,parseInt(retryAfter,10)):10;
          setRateLimitWait(waitSec);
          throw new Error(`RATE_LIMITED:${waitSec}`);
        }
        throw new Error(String(body.code||`HTTP_${response.status}`));
      }
      try{window.localStorage.removeItem(draftKey)}catch{/* لا شيء */}
      setSubmitted({...body.participant,journeyAccessToken:body.journeyAccessToken,guardianAccessToken:body.guardianAccessToken,journeyUrl:body.journeyUrl,guardianUrl:body.guardianUrl});
      hapticSuccess()
    }catch(error){
      hapticError();
      const code=error instanceof Error?error.message:'SERVER_ERROR';
      setSubmitError(registrationError(code,ar))
    }finally{
      setSubmitting(false)
    }
  };
  if(submitted) return <div className="max-w-xl mx-auto px-4 py-16"><div className="mizan-surface p-8 text-center"><span className="w-14 h-14 rounded-full bg-[var(--emerald-soft)] text-[color:var(--emerald)] grid place-items-center mx-auto"><BadgeCheck className="w-7 h-7"/></span><div className="mizan-kicker mt-5">{submitted.code}</div><h1 className="font-display text-2xl font-black mt-2">{submitted.status==='approved'?(pl('تم قبول مشاركتك', 'Participation approved')):(pl('تم استلام طلبك', 'Application received'))}</h1><p className="text-sm text-[color:var(--muted)] mt-2">{submitted.status==='approved'?(pl('تم إنشاء ملفك ورحلتك فعليًا. احتفظ برابطك الخاص.', 'Your participant record and journey are ready. Keep your private link.')):(pl('تم إنشاء رحلتك، ويحتاج الطلب مراجعة وفق سياسة المسابقة.', 'Your journey is ready while the application awaits policy review.'))}</p><div className="mt-6 grid gap-2 sm:grid-cols-2"><Button onClick={()=>{if(onSuccess)onSuccess(submitted);else window.location.href=submitted.journeyUrl}}>{pl('فتح رحلة الطالب', 'Open participant journey')}</Button><Button variant="outline" onClick={()=>void navigator.clipboard.writeText(submitted.guardianUrl)}>{pl('نسخ رابط ولي الأمر', 'Copy guardian link')}</Button></div><p className="mt-4 text-[11px] leading-5 text-[#68706b]">{pl('رابط ولي الأمر مستقل ويعمل من جهاز آخر. لن يظهر الرمزان الخامان مرة أخرى بعد مغادرة هذه الصفحة.', 'The guardian link is independent and works on another device. Raw access codes are shown only now.')}</p></div></div>;
  return <div className="max-w-2xl mx-auto px-4 sm:px-6 py-7"><div className="mb-6"><div className="mb-4 flex items-center justify-between gap-3"><div className="mizan-kicker">{pl('التسجيل الإلكتروني', 'ONLINE REGISTRATION')}</div><PublicLanguageSwitcher/></div><h1 className="font-display text-3xl font-black mt-3">{bilingualName(competition,ar)}</h1><DnaStepper className="!mt-5" size="sm" ariaLabel={pl('خطوات التسجيل', 'Registration steps')} stateText={ar?undefined:{done:'done',current:'current',pending:'upcoming',returned:'returned',blocked:'blocked'}} steps={steps.map((s,i)=>({key:s.en,label:pl(s.ar,s.en),state:i<step?'done':i===step?'current':'pending'}))}/></div>
  <div className="mizan-surface p-6 sm:p-8 min-h-[420px]">
   {step===0&&<div className="space-y-5"><Title icon={UserRound} title={pl('بياناتك', 'Your profile')} sub={pl('تظهر فقط الحقول التي اختارتها هذه المسابقة.', 'Only fields enabled by this competition are shown.')}/>{draftRestored&&<p role="status" className="text-xs font-bold text-[color:var(--emerald-2)]">{pl('استُعيدت مسودتك المحفوظة على هذا الجهاز.', 'Your saved draft on this device was restored.')}</p>}<div className="grid sm:grid-cols-2 gap-4">{shownFields.map(f=>{
 if(f.custom)return <CustomField key={f.id} field={f} ar={ar} value={custom[f.id]} required={isFieldRequired(f,answers,now)} error={customErrors.find(e=>e.fieldId===f.id)?.code} onChange={v=>setCustom(c=>({...c,[f.id]:v}))}/>;
 const label=(ar?f.labelArabic:f.labelEnglish)+(isFieldRequired(f,answers,now)?' *':''); const value=fieldValue(f.id);
 const set=(raw:string)=>{ const map:Record<string,string>={fullNameArabic:'fullNameArabic',fullName:'fullName',email:'email',phone:'phone',country:'country',nationality:'nationality',dateOfBirth:'dateOfBirth',gender:'gender',identity:'nationalIdOrPassport'}; const key=map[f.id]; if(key)setForm(prev=>({...prev,[key]:normalizeFieldValue(f.id,f.type,raw)})); };
 // الدولة: قائمة كل دول العالم مع بحث سريع، بدل قائمة ثابتة قصيرة.
 if(f.id==='country'||f.id==='nationality'){const key=f.id;return <CountryField key={f.id} label={label} value={value} ar={ar} onChange={(v)=>setForm(prev=>({...prev,[key]:v}))}/>;}
 if(f.type==='select') return <label key={f.id} className="block"><span className="block text-base font-black text-[#3f4642] mb-2">{label}</span><select value={value} onChange={e=>set(e.target.value)} className="mizan-input text-base min-h-14">{f.options?.map(o=><option key={o.value} value={o.value}>{ar?o.labelArabic:o.labelEnglish}</option>)}</select></label>;
 const invalid=f.type==='email'&&f.required&&value.trim().length>0&&!isValidEmail(value);
 return <div key={f.id}><Input label={label} type={f.type==='email'?'email':f.type==='date'?'date':f.type==='phone'?'tel':'text'} value={value} onChange={set} dir={f.id==='fullNameArabic'?'rtl':f.id==='fullName'||f.type==='email'?'ltr':undefined}/>{invalid&&<span className="mt-1 block text-[11px] font-bold text-[color:var(--danger)]">{pl('صيغة البريد غير صحيحة', 'Invalid email format')}</span>}</div>;
 })}</div></div>}
   {step===1&&<div className="space-y-5"><Title icon={FileCheck2} title={pl('اختر مشاركتك', 'Choose your entry')} sub={pl('الفئة تحدد نطاق الحفظ وشروط الأهلية، ثم تختار الرواية المعتمدة صراحةً قبل المتابعة.', 'The category defines the memorization scope and eligibility; then explicitly confirm its approved reading before continuing.')}/><div className="space-y-2">{competition.categories.length?competition.categories.map(c=><button key={c.id} type="button" onClick={()=>setForm({...form,categoryId:c.id,riwaya:''})} className={`w-full p-4 rounded-2xl border text-start transition ${form.categoryId===c.id?'border-[color:var(--emerald)] bg-[var(--emerald-soft)]':'border-[#deddd6] bg-white hover:bg-[var(--canvas)]'}`}><div className="font-black text-sm">{bilingualName(c,ar)}</div><div className="text-[11px] text-[color:var(--muted)] mt-1">{describeScope(categoryScopeOf(c),ar)}</div></button>):<div role="status" className="rounded-2xl border border-[#e0cfb4] bg-[#F5EDE2] p-5 text-center"><div className="text-sm font-black text-[#725630]">{pl('لم تُنشر فئات التسجيل بعد', 'Registration categories are not published yet')}</div><p className="text-xs text-[#77654a] mt-2">{pl('راجع رابط المسابقة لاحقًا أو تواصل مع الجهة المنظمة.', 'Please check this competition link later or contact the organizer.')}</p></div>}</div>{category&&<div className="rounded-2xl border border-[#dcdad2] bg-white p-4"><div className="text-xs font-black text-[#4e5752]">{pl('الرواية', 'Riwaya / reading')}</div>{allowedReadings.length?<div className="mt-3 space-y-2">{allowedReadings.map(r=>{const on=form.riwaya.trim()===r;return <button key={r} type="button" onClick={()=>setForm(f=>({...f,riwaya:r}))} aria-pressed={on} className={`w-full rounded-xl border px-4 py-3 text-start transition ${on?'border-[color:var(--emerald)] bg-[var(--emerald-soft)] text-[color:var(--emerald)]':'border-[#deddd6] hover:bg-[var(--canvas)]'}`}><span className="inline-flex items-center gap-2 text-sm font-black"><span className={`w-5 h-5 rounded-full border grid place-items-center ${on?'border-[color:var(--emerald)] bg-[var(--emerald)] text-white':'border-[#bfc2be]'}`}>{on?<Check className="w-3.5 h-3.5"/>:null}</span>{r}</span></button>;})}</div>:<div role="alert" className="mt-3 rounded-xl bg-[var(--danger-soft)] p-3 text-xs font-bold text-[#87483f]">{pl('هذه الفئة لم تُضبط لها رواية بعد. تواصل مع الجهة المنظمة.', 'This category does not have an approved reading yet. Contact the organizer.')}</div>}{allowedReadings.length>0&&!readingOk&&<div role="status" className="mt-2 text-[11px] font-bold text-[#8a6536]">{pl('اختر الرواية أعلاه للمتابعة.', 'Select the reading above to continue.')}</div>}</div>}<div className="rounded-xl bg-[#f1efe9] p-3 text-xs text-[#656d68]">{policy.registration.autoApproveEligible?(pl('إذا استوفيت الشروط الموضوعية يمكن اعتمادك تلقائيًا.', 'Eligible applications may be auto-approved.')):(pl('كل الطلبات تمر على مراجعة بشرية في هذه المسابقة.', 'This competition requires human application review.'))}</div></div>}
    {step===reviewStep&&<div className="space-y-5"><Title icon={BadgeCheck} title={pl('مراجعة واحدة', 'One final review')} sub={pl('لن تعيد إدخال هذه البيانات في الاستقبال أو اللجنة أو الشهادة.', 'These details will not be re-entered at gate, committee or certificate.')}/><div className="divide-y divide-[#e5e3dc]"><ReviewRow label={pl('الاسم', 'Name')} value={ar?form.fullNameArabic:form.fullName}/><ReviewRow label={pl('الفئة', 'Category')} value={ar?category?.nameArabic||'—':category?.name||'—'}/><ReviewRow label={pl('الرواية', 'Riwaya')} value={form.riwaya||'—'}/><ReviewRow label={pl('البريد', 'Email')} value={form.email}/></div><div className="rounded-2xl bg-[#f3f1eb] p-4 space-y-3">{/* أوافق على شروط المشاركة وأوافق على سياسة الخصوصية */}<Consent checked={termsAccepted&&privacyAccepted} onChange={v=>{setTermsAccepted(v);setPrivacyAccepted(v);}} ar={ar} label={pl('أوافق على شروط المشاركة وعلى سياسة الخصوصية.', 'I accept the participation terms and privacy policy.')}/>{policy.judging.requireAudioRecording&&<Consent checked={audioAccepted} onChange={setAudioAccepted} ar={ar} label={pl('أوافق على تسجيل تلاوتي صوتيًا؛ وهو مطلوب لهذه المسابقة وفق لائحتها.', 'I consent to audio recording of my recitation; it is required by this competition policy.')}/>}{guardianRequired&&<div className="pt-2 border-t border-[#ddd] space-y-3"><input value={guardianName} onChange={e=>setGuardianName(e.target.value)} placeholder={pl('اسم ولي الأمر', 'Guardian name')} className="mizan-input text-base min-h-14"/><Consent checked={guardianAccepted} onChange={setGuardianAccepted} label={pl('موافقة ولي الأمر على المشاركة.', 'Guardian consent to participate.')}/></div>}</div></div>}
   {isValidEmail(form.email)&&<RemindMeLater ar={ar} competitionId={competition.id} email={form.email}/>}
   {submitError&&<div role="alert" className="mt-5 rounded-xl bg-[var(--danger-soft)] p-3 text-xs font-bold text-[#87483f]">{submitError}</div>}
   <div className="mt-8 pt-5 border-t border-[#e5e3dc] flex items-center justify-between"><Button variant="ghost" disabled={step===0||submitting} onClick={()=>setStep(s=>Math.max(0,s-1))} icon={ar?<ArrowRight className="w-4 h-4"/>:<ArrowLeft className="w-4 h-4"/>}>{pl('رجوع', 'Back')}</Button>{step<reviewStep?<Button className="mz-btn-idle" disabled={!canNext} onClick={()=>setStep(s=>s+1)} icon={ar?<ArrowLeft className="w-4 h-4"/>:<ArrowRight className="w-4 h-4"/>}>{pl('التالي', 'Next')}</Button>:<Button className="mz-btn-idle" disabled={submitting||rateLimitWait>0||!requiredConsentsAccepted||!readingOk||(guardianRequired&&(!guardianAccepted||!guardianName.trim()))} onClick={()=>void submit()}>{submitting?'…':rateLimitWait>0?(plf('انتظر ({{n}}) ث','Wait ({{n}}s)',{n:rateLimitWait})):(pl('إرسال الطلب', 'Submit'))}</Button>}</div>
  </div>
 </div>
}
const registrationError=(code:string,ar:boolean)=>{const [key,extra]=code.split(':');if(key==='RATE_LIMITED'){const s=Number(extra)||0;if(s>0)return plf('تكررت المحاولات سريعًا. يرجى الانتظار {{s}} ثوانٍ ثم المحاولة مجددًا.','Too many attempts. Please wait {{s}} seconds and retry.',{s});return pl('تكررت المحاولات سريعًا. انتظر قليلًا ثم حاول.', 'Too many attempts. Please wait and retry.');}const labels:Record<string,[string,string]>={COMPETITION_NOT_FOUND:['لم نعثر على المسابقة.','Competition not found.'],COMPETITION_REGISTRATION_CLOSED:['التسجيل مغلق لهذه المسابقة.','Registration is closed for this competition.'],REGISTRATION_IDENTITY_REQUIRED:['رقم الهوية أو الجواز مطلوب وفق سياسة المسابقة.','ID or passport number is required by competition policy.'],REGISTRATION_CATEGORY_INVALID:['الفئة المختارة لم تعد متاحة. حدّث الصفحة واختر من جديد.','The selected category is no longer available.'],REGISTRATION_AGE_NOT_ELIGIBLE:['العمر لا يطابق شروط الفئة المختارة.','Age does not meet the selected category rules.'],REGISTRATION_GENDER_NOT_ELIGIBLE:['الفئة المختارة لا تطابق شروط المشاركة.','The selected category does not match the entry rules.'],REGISTRATION_CONSENT_REQUIRED:['يلزم قبول الشروط والخصوصية.','Terms and privacy consent are required.'],REGISTRATION_AUDIO_CONSENT_REQUIRED:['يلزم قبول تسجيل التلاوة صوتيًا لهذه المسابقة.','Audio recording consent is required for this competition.'],REGISTRATION_GUARDIAN_REQUIRED:['يلزم اسم وموافقة ولي الأمر.','Guardian name and consent are required.'],REGISTRATION_NOT_ELIGIBLE:['الطلب لا يطابق شروط الأهلية المنشورة.','The application does not meet published eligibility rules.'],REGISTRATION_POLICY_REQUIRES_REVIEW:['هذه الحالة تحتاج تسجيلًا بمراجعة الجهة.','This case requires organizer-assisted registration.'],RATE_LIMITED:['تكررت المحاولات سريعًا. انتظر قليلًا ثم حاول.','Too many attempts. Please wait and retry.'],PUBLIC_REGISTRATION_NOT_CONFIGURED:['خدمة التسجيل غير مهيأة على الخادم.','Registration service is not configured.'],FIRESTORE_UNAVAILABLE:['تعذّر الوصول إلى سجل المسابقة الرسمي الآن. لم يُنشأ تسجيل ناقص أو مخفي؛ حاول مجددًا بعد قليل.','The official competition store is unavailable right now. No hidden or partial registration was created; please try again shortly.'],FIRESTORE_PERMISSION_DENIED:['تعذر الحفظ بسبب صلاحيات الخادم. تواصل مع الجهة.','The server could not save due to a permission error.'],
 /* هذه رفضاتٌ يستطيع مقدّم الطلب إصلاحها بنفسه، وكانت كلها تسقط على «حدث خطأ في الخادم» —
    فيُقال له إن العطل من المنصة وهو في الحقيقة حقلٌ ينقصه رقم أو تاريخ. */
 REGISTRATION_EMAIL_INVALID:['صيغة البريد الإلكتروني غير صحيحة.','The email address is not valid.'],
 REGISTRATION_PHONE_INVALID:['صيغة رقم الهاتف غير صحيحة.','The phone number is not valid.'],
 REGISTRATION_DATE_OF_BIRTH_INVALID:['تاريخ الميلاد غير صحيح. تأكد من اليوم والشهر والسنة.','The date of birth is not valid.'],
 REGISTRATION_FIELD_REQUIRED:['أحد الحقول المطلوبة فارغ. راجع النموذج وأكمل الناقص.','A required field is empty. Review the form and complete it.'],
 REGISTRATION_READING_INVALID:['الرواية المختارة غير متاحة في هذه المسابقة.','The selected reading is not available in this competition.'],
 REGISTRATION_CLOSED:['التسجيل مغلق لهذه المسابقة.','Registration is closed for this competition.'],
 REGISTRATION_REJECTED:['لم يُقبل الطلب وفق شروط هذه المسابقة. تواصل مع الجهة المنظِّمة.','The application was not accepted under this competition’s rules. Contact the organizer.'],
 REGISTRATION_NOT_CONFIGURED:['خدمة التسجيل غير مهيأة على الخادم.','Registration service is not configured.'],
 REGISTRATION_ALREADY_REGISTERED:['سُجّلت بهذه البيانات مسبقًا في هذه المسابقة. افتح رابط رحلتك الذي وصلك بعد التسجيل، أو تواصل مع الجهة المنظِّمة إن فقدته.','You are already registered in this competition with these details. Open the journey link you received, or contact the organizer if you lost it.'],
 DUPLICATE_ID:['هذا الرقم مسجّل مسبقًا في هذه المسابقة.','This ID is already registered in this competition.']};if(labels[key])return pl(...(labels[key] as [string, string]));if(code==='Failed to fetch'||code.startsWith('HTTP_'))return pl('تعذر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.', 'Could not reach the server. Check your connection and retry.');return pl('حدث خطأ في الخادم ولم يُسجل الطلب. أعد المحاولة.', 'A server error occurred and the application was not saved.')};
const Input=({label,value,onChange,type='text',dir}:{label:string;value:string;onChange:(v:string)=>void;type?:string;dir?:'rtl'|'ltr'})=><label className="block"><span className="block text-base font-black text-[#3f4642] mb-2">{label}</span>{type==='date'?<DateInput value={value} onChange={e=>onChange(e.target.value)} className="text-base min-h-14"/>:<input type={type} dir={dir} value={value} onChange={e=>onChange(e.target.value)} className="mizan-input text-base min-h-14"/>}</label>;

/* حقل الدولة: قائمة كل دول العالم مع بحث سريع (عربي/إنجليزي/رمز). القيمة تُخزَّن ثنائية اللغة. */
const CountryField:React.FC<{label:string;value:string;ar:boolean;onChange:(v:string)=>void}>=({label,value,ar,onChange})=>{
 const [open,setOpen]=useState(false); const [q,setQ]=useState('');
 const results=useMemo(()=>searchCountries(q).slice(0,60),[q]);
 const shown=value?localizedCountry(value,ar):(pl('اختر الدولة', 'Select country'));
 return <label className="block relative"><span className="block text-base font-black text-[#3f4642] mb-2">{label}</span>
  <button type="button" onClick={()=>setOpen(o=>!o)} className="w-full rounded-xl border border-[#dcdad2] bg-white px-3 py-3 text-sm text-start flex items-center justify-between gap-2">
   <span className={value?'':'text-[#9a9f9b]'}>{shown}</span>
   <ChevronDown aria-hidden="true" className={`w-4 h-4 shrink-0 text-[#5f6761] transition ${open?'rotate-180':''}`}/>
  </button>
  {open&&<div className="absolute z-20 mt-1 w-full rounded-xl border border-[#dcdad2] bg-white shadow-lg overflow-hidden">
   <input autoFocus value={q} onChange={e=>setQ(e.target.value)} placeholder={pl('ابحث عن دولة…', 'Search country…')} className="w-full border-b border-[#eceae3] px-3 py-2.5 text-sm outline-none"/>
   <div className="max-h-64 overflow-y-auto">
    {results.length===0&&<div className="px-3 py-3 text-xs text-[#9a9f9b]">{pl('لا توجد نتيجة', 'No match')}</div>}
    {results.map(c=><button key={c.code} type="button" onClick={()=>{onChange(countryStoredValue(c));setOpen(false);setQ('')}} className="w-full text-start px-3 py-2.5 text-sm hover:bg-[#f3f1eb] flex items-center justify-between gap-3"><span>{ar?c.ar:c.en}</span><span className="text-[11px] text-[#9a9f9b]">{c.code}</span></button>)}
   </div>
  </div>}
 </label>;
};
const Title=({icon:Icon,title,sub}:{icon:React.ComponentType<{className?:string}>;title:string;sub:string})=><div className="flex items-start gap-3"><span className="w-10 h-10 rounded-xl bg-[var(--emerald-soft)] text-[color:var(--emerald)] grid place-items-center"><Icon className="w-5 h-5"/></span><div><h2 className="text-xl font-black">{title}</h2><p className="text-xs text-[color:var(--muted)] mt-1">{sub}</p></div></div>;
const ReviewRow=({label,value}:{label:string;value:string})=><div className="py-3 flex items-center justify-between gap-4"><span className="text-xs text-[color:var(--muted)]">{label}</span><span className="text-sm font-bold text-end">{value}</span></div>;

/*
 * الموافقةُ على وثيقةٍ تُعرض بناشرها ورابطها.
 *
 * ونصُّ الناشر ليس زينة: ميزان يُباع على ثلاث طبقات، فقد تكون الوثيقةُ للمشغّل أو
 * للمنصّة لا للجهة التي يسجّل عندها المتسابق. فيُقال له مِن أين صدرت، ويُكتب ذلك في
 * أثره. أمّا أن يوقّع على وثيقةٍ يظنّها لجهته وهي لغيرها فهو ما لا يُقبل.
 */
type ConsentDocument={published:boolean;publisher?:string;inherited?:boolean;version?:string;url?:string};
const Consent=({checked,onChange,label,document:doc,ar}:{checked:boolean;onChange:(v:boolean)=>void;label:string;document?:ConsentDocument;ar?:boolean})=><label className="mizan-consent text-sm font-semibold text-[#4f5752]"><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)} className="w-4 h-4 accent-[var(--emerald)]"/><span>{label}{doc?.published&&doc.publisher?<span className="mt-1 block text-[11px] font-bold text-[#6b716d]">{doc.url?<a href={doc.url} target="_blank" rel="noreferrer noopener" className="underline">{pl('اقرأ الوثيقة', 'Read the document')}</a>:null}{doc.url?' · ':''}{pl('صادرة عن', 'Issued by')} {doc.publisher}{doc.version?` · ${pl('نسخة', 'v')} ${doc.version}`:''}</span>:null}</span></label>;

/*
 * حقلٌ مخصّص من منشئ النموذج. يُعرض بنوعه، ويعلن خطأه لقارئ الشاشة، ولا يظهر أصلًا إن
 * أخفاه شرط — فالمخفيّ لا يُطلب ولا يُرسل.
 */
const CustomField:React.FC<{field:RegistrationFieldDefinition;ar:boolean;value:Answers[string];required:boolean;error?:string;onChange:(v:Answers[string])=>void}>=({field:f,ar,value,required,error,onChange})=>{
 const id=`reg-${f.id}`;const label=(ar?f.labelArabic:f.labelEnglish)+(required?' *':'');const help=ar?f.helpArabic:f.helpEnglish;
 const touched=value!==undefined&&value!=='';const showError=touched&&error&&error!=='REQUIRED';
 const describedBy=[help?`${id}-help`:'',showError?`${id}-error`:''].filter(Boolean).join(' ')||undefined;
 const errorText=showError?(pl('قيمة غير صالحة لهذا الحقل.', 'This value is not valid.')):'';
 if(f.type==='section')return <div className="sm:col-span-2 border-t border-[#e5e3dc] pt-4"><h3 className="text-base font-black">{ar?f.labelArabic:f.labelEnglish}</h3>{help&&<p className="text-xs text-[color:var(--muted)] mt-1">{help}</p>}</div>;
 const wrap=(control:React.ReactNode,wide=false)=><div className={wide?'sm:col-span-2':''}><label htmlFor={id} className="block text-base font-black text-[#3f4642] mb-2">{label}</label>{control}{help&&<p id={`${id}-help`} className="mt-1 text-[11px] text-[color:var(--muted)]">{help}</p>}{showError&&<p id={`${id}-error`} role="alert" className="mt-1 text-[11px] font-bold text-[color:var(--danger)]">{errorText}</p>}</div>;
 const common={id,'aria-describedby':describedBy,'aria-invalid':showError?true:undefined,'aria-required':required||undefined} as const;
 switch(f.type){
  case 'long_text':return wrap(<textarea {...common} value={String(value??'')} maxLength={f.maxLength||4000} onChange={e=>onChange(e.target.value)} className="mizan-input text-base min-h-28"/>,true);
  case 'number':return wrap(<input {...common} type="number" inputMode="decimal" min={f.min} max={f.max} value={value===undefined?'':String(value)} onChange={e=>onChange(e.target.value===''?undefined:Number(e.target.value))} className="mizan-input text-base min-h-14" dir="ltr"/>);
  case 'date':return wrap(<DateInput {...common} value={String(value??'')} onChange={e=>onChange(e.target.value)} className="text-base min-h-14"/>);
  case 'email':return wrap(<input {...common} type="email" dir="ltr" value={String(value??'')} onChange={e=>onChange(e.target.value.trim())} className="mizan-input text-base min-h-14"/>);
  case 'phone':return wrap(<input {...common} type="tel" dir="ltr" value={String(value??'')} onChange={e=>onChange(e.target.value)} className="mizan-input text-base min-h-14"/>);
  case 'select':return wrap(<select {...common} value={String(value??'')} onChange={e=>onChange(e.target.value)} className="mizan-input text-base min-h-14"><option value=""/>{f.options?.map(o=><option key={o.value} value={o.value}>{ar?o.labelArabic:o.labelEnglish}</option>)}</select>);
  case 'multi_select':{const list=Array.isArray(value)?value:[];return <fieldset className="sm:col-span-2" aria-describedby={describedBy}><legend className="text-base font-black text-[#3f4642] mb-2">{label}</legend><div className="flex flex-wrap gap-3">{f.options?.map(o=><label key={o.value} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={list.includes(o.value)} onChange={e=>onChange(e.target.checked?[...list,o.value]:list.filter(x=>x!==o.value))}/>{ar?o.labelArabic:o.labelEnglish}</label>)}</div>{help&&<p id={`${id}-help`} className="mt-1 text-[11px] text-[color:var(--muted)]">{help}</p>}</fieldset>}
  case 'country':return <div><CountryField label={label} value={String(value??'')} ar={ar} onChange={v=>onChange(v)}/></div>;
  case 'checkbox':case 'consent':return <label className="sm:col-span-2 flex items-start gap-2 text-sm font-semibold"><input id={id} type="checkbox" aria-describedby={describedBy} checked={value===true} onChange={e=>onChange(e.target.checked)} className="mt-1 w-4 h-4 accent-[var(--emerald)]"/><span>{label}{help&&<span id={`${id}-help`} className="block text-[11px] text-[color:var(--muted)]">{help}</span>}</span></label>;
  case 'file':return wrap(<p className="text-xs text-[color:var(--muted)]">{pl('تُرفع المستندات بعد التسجيل من رابط رحلتك الخاص.', 'Documents are uploaded after registration from your private journey link.')}</p>);
  default:return wrap(<input {...common} type="text" maxLength={f.maxLength||300} value={String(value??'')} onChange={e=>onChange(e.target.value)} className="mizan-input text-base min-h-14"/>);
 }
};

/*
 * «ذكّرني لاحقًا» — اختيار صريح لا افتراضي. لا يُرسل إلى الخادم إلا البريد والمسابقة؛ المسودة
 * نفسها تبقى على هذا الجهاز. تذكير واحد بعد يوم، ويُلغى تلقائيًا إن أكمل التسجيل.
 */
const RemindMeLater:React.FC<{ar:boolean;competitionId:string;email:string}>=({ar,competitionId,email})=>{
 const [state,setState]=useState<'idle'|'busy'|'done'|'error'>('idle');
 const request=async()=>{
  setState('busy');
  try{const r=await fetch(`/api/public/competitions/${encodeURIComponent(competitionId)}/registration/reminder`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,locale:publicLocale()==='ar'?'ar':'en'})});setState(r.status===202?'done':'error')}catch{setState('error')}
 };
 if(state==='done')return <p role="status" className="mt-5 text-xs font-bold text-[color:var(--emerald-2)]">{pl('سنذكّرك مرة واحدة غدًا إن لم تُكمل التسجيل. يمكنك إيقافه من رابط الرسالة.', 'We will remind you once tomorrow if you have not finished. You can stop it from the link in the email.')}</p>;
 return <div className="mt-5 rounded-xl border border-[#e5e3dc] p-3 text-xs">
  <button type="button" disabled={state==='busy'} onClick={()=>void request()} className="min-h-11 font-black text-[color:var(--emerald)] underline">{pl('ذكّرني بالبريد إن لم أُكمل التسجيل', 'Email me a reminder if I do not finish')}</button>
  <p className="mt-1 text-[color:var(--muted)]">{pl('اختياري. يُحفظ بريدك واسم المسابقة فقط، وتبقى بياناتك الأخرى على هذا الجهاز.', 'Optional. Only your email and this competition are stored; everything else stays on this device.')}</p>
  {state==='error'&&<p role="alert" className="mt-1 font-bold text-[color:var(--danger)]">{pl('تعذّر تسجيل الطلب الآن.', 'Could not save the request right now.')}</p>}
 </div>;
};
