import React, {useEffect, useState} from 'react';
import { createUserWithEmailAndPassword, deleteUser, getMultiFactorResolver, signInWithEmailAndPassword, SAMLAuthProvider, OAuthProvider, TotpMultiFactorGenerator, type MultiFactorResolver, type User } from 'firebase/auth';
import { FlaskConical, KeyRound, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { signInWithProvider } from '../../lib/sso-signin';
import { ssoOffered } from '../../lib/sso-fallback';
import { isAppleNativeShell } from '../../lib/appleNativeShell';
import { auth } from '../../lib/firebase';
import { activationTokenFromLocation } from '../../lib/useMizanAuth';
import { useAppStore, enterDemoSessionIsolated, DEMO_AVAILABLE } from '../../lib/store';
import { Button } from '../design-system/Button';
import { MizanLogo } from '../design-system/MizanLogo';
import { serverErrorLabel } from '../../lib/ui-language';
import { LinkedSignInButtons } from './LinkedSignIn';

type InvitationPreview={email:string;displayName:string;requestedRole:string;organizationId:string;competitionId?:string;expiresAt:string;existingAccount?:boolean};

/*
 * مدخل العرض: بيئة معزولة ببيانات مصطنعة، بلا حساب ولا اتصال بأي مسابقة حقيقية.
 * يطلب صندوقًا من الخادم (الجدار في server/demo-sandbox.ts) ثم يفتح العرض المحلي. زرٌّ بنصٍّ
 * واضح، ويظهر في كل فروع شاشة الدخول: الدخول العادي، والدعوة، والتحقق بخطوتين.
 */
const DemoEntry:React.FC<{ar:boolean}>=({ar})=>{
 const [busy,setBusy]=useState(false);const [note,setNote]=useState('');
 const go=async()=>{
  if(busy)return;setBusy(true);setNote('');
  const result=await enterDemoSessionIsolated();
  if(result==='disabled')setNote(ar?'النسخة التجريبية غير متاحة في هذا النشر.':'The demo is not available on this deployment.');
  else if(result==='busy')setNote(ar?'النسخة التجريبية مشغولة الآن. حاول بعد دقيقة.':'The demo is busy right now. Try again in a minute.');
  setBusy(false);
 };
 return <div className="mt-5 pt-4 border-t border-[#e4e0d5]" data-testid="demo-entry">
  <button type="button" disabled={busy} onClick={()=>void go()}
   className="w-full min-h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-[#d8b86a] bg-gradient-to-b from-[#fdf7e8] to-[#f6e8c6] px-5 text-base font-black text-[#6b5314] shadow-[0_6px_18px_rgba(138,106,28,.14)] transition hover:from-[#faf0d8] hover:to-[#f0dcae] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8a6a1c] disabled:opacity-60">
   <FlaskConical className="w-5 h-5" aria-hidden="true"/>
   <span>{busy?'…':ar?'جرّب النسخة التجريبية':'Try the demo'}</span>
  </button>
  <p className="mt-2 text-center text-xs font-bold text-[#6b5f45]">{ar?'بيانات مصطنعة — لا تتصل بأي مسابقة حقيقية':'Synthetic data — not connected to any real competition'}</p>
  {note&&<p role="status" className="mt-2 text-center text-xs font-bold text-[#8a2f2f]">{note}</p>}
 </div>;
};

export const AuthPortal:React.FC=()=>{
 const {language}=useAppStore();const ar=language==='ar';
 const activationToken=activationTokenFromLocation();
 const [preview,setPreview]=useState<InvitationPreview|null>(null); const [previewLoading,setPreviewLoading]=useState(Boolean(activationToken));
 const [existingMode,setExistingMode]=useState(false);
 const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [confirmPassword,setConfirmPassword]=useState('');
 const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
 const [mfaResolver,setMfaResolver]=useState<MultiFactorResolver|null>(null); const [mfaCode,setMfaCode]=useState('');

 const AUTH_AR:Record<string,string>={
  'auth/invalid-credential':'بيانات الدخول غير صحيحة.',
  'auth/wrong-password':'كلمة المرور غير صحيحة.',
  'auth/user-not-found':'لا يوجد حساب بهذا البريد.',
  'auth/invalid-email':'صيغة البريد غير صحيحة.',
  'auth/missing-password':'اكتب كلمة المرور.',
  'auth/weak-password':'اختر كلمة مرور أقوى (8 أحرف على الأقل).',
  'auth/email-already-in-use':'هذا البريد لديه حساب بالفعل. اختر «لدي حساب» وسجّل الدخول بكلمة مروره الحالية.',
  'auth/user-disabled':'هذا الحساب موقوف. راجع إدارة الجهة.',
  'auth/too-many-requests':'محاولات كثيرة متتابعة، فأُوقف الدخول مؤقتًا. انتظر دقائق ثم أعد المحاولة.',
  'auth/network-request-failed':'تعذّر الاتصال بخدمة الهوية. راجع الشبكة ثم أعد المحاولة.',
  'auth/unauthorized-domain':'هذا النطاق غير مصرّح به في إعدادات الهوية.',
  'auth/operation-not-allowed':'الدخول بالبريد وكلمة المرور غير مفعّل في إعدادات الهوية.',
  'auth/api-key-not-valid':'مفتاح الواجهة مرفوض. راجع قيود المفتاح والنطاقات المسموح بها.',
  'auth/internal-error':'رفضت خدمة الهوية الطلب. راجع إعدادات خدمة الهوية.',
 };

 useEffect(()=>{
  if(!activationToken){setPreviewLoading(false);return;}
  let live=true;
  void fetch('/api/identity/invitation/preview',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({activationToken})})
   .then(async r=>({ok:r.ok,body:await r.json().catch(()=>({}))}))
   .then(({ok,body})=>{if(!live)return;if(!ok){setMessage(ar?'رابط التفعيل غير صالح أو انتهت صلاحيته. اطلب QR جديدًا من مدير المسابقة.':'Activation link is invalid or expired. Ask the competition manager for a new QR.');return;}setPreview(body.invitation as InvitationPreview);setEmail(String(body.invitation?.email||''));setExistingMode(Boolean(body.invitation?.existingAccount));})
   .catch(()=>{if(live)setMessage(ar?'تعذر التحقق من دعوة التفعيل. أعد المحاولة.':'Could not verify the activation invitation.');})
   .finally(()=>{if(live)setPreviewLoading(false)});
  return()=>{live=false};
 },[activationToken,ar]);

 const finishActivation=async(user:User)=>{
  if(!activationToken)return;
  const token=await user.getIdToken(true);
  const r=await fetch('/api/identity/activate',{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({activationToken})});
  const body=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(String(body.code||'ACTIVATION_FAILED'));
  if(window.location.hash.startsWith('#a='))history.replaceState(null,'',`${window.location.pathname}${window.location.search}`);
  window.location.reload();
 };

 /*
  * الدخول الموحّد: إن كان نطاق البريد لجهةٍ فعّلت SSO، يظهر زرّ الدخول عبر مزوّدها. التحقق
  * يجري في Identity Platform، والصلاحية تبقى منحةً من حوكمة الهويات لا من المزوّد.
  */
 const [sso,setSso]=useState<{providerId:string;protocol:'saml'|'oidc';displayName:string;preferSso:boolean}|null>(null);
 useEffect(()=>{const domain=email.split('@')[1]||'';if(!ssoOffered(isAppleNativeShell())||!/\./.test(domain)){setSso(null);return}const t=window.setTimeout(()=>{fetch(`/api/public/sso/discover?email=${encodeURIComponent(email)}`).then(r=>r.ok?r.json():null).then(b=>setSso(b?.provider||null)).catch(()=>setSso(null))},400);return()=>window.clearTimeout(t)},[email]);
 const signInWithSso=async()=>{
  if(!sso||!ssoOffered(isAppleNativeShell()))return;setBusy(true);setMessage('');
  try{const provider=sso.protocol==='saml'?new SAMLAuthProvider(sso.providerId):new OAuthProvider(sso.providerId);const cred=await signInWithProvider(provider);if(cred&&activationToken)await finishActivation(cred.user)}
  catch(e){setMessage(ar?'تعذّر الدخول الموحّد. تأكد أن حسابك في جهتك مفعّل، أو ادخل بكلمة المرور.':'Organization sign-in failed. Check your organization account or use your password.')}
  finally{setBusy(false)}
 };

 const signIn=async()=>{
  setBusy(true);setMessage('');
  try{
   const cred=await signInWithEmailAndPassword(auth,email,password);
   if(activationToken)await finishActivation(cred.user);
  }catch(e:unknown){
   const code=String((e as {code?:string;message?:string})?.code||'');
   const raw=String((e as Error)?.message||'');
   if(code==='auth/multi-factor-auth-required'){
    try{const resolver=getMultiFactorResolver(auth,e as Parameters<typeof getMultiFactorResolver>[1]);if(!resolver.hints.some(h=>h.factorId===TotpMultiFactorGenerator.FACTOR_ID)){setMessage(ar?'الحساب يتطلب عامل تحقق غير مدعوم في هذه الشاشة.':'This account requires an unsupported second factor.');return;}setMfaResolver(resolver);setMfaCode('');setPassword('');setMessage('');return;}catch{setMessage(ar?'تعذر بدء التحقق بخطوتين. أعد المحاولة.':'Could not start two-step verification. Try again.');return;}
   }
   {const serverCode=raw.includes(':')?String(raw.split(':').pop()||'').trim():(/^[A-Z][A-Z0-9_]{3,}$/.test(raw)?raw:'');setMessage(ar?(AUTH_AR[code]||(serverCode?serverErrorLabel(serverCode,true):'تعذّر تسجيل الدخول. تحقق من البيانات وحاول مرة أخرى.')):(AUTH_AR[code]||'Sign-in failed'));}
  }finally{setBusy(false)}
 };

 const createInvitedAccount=async()=>{
  if(!preview)return;
  if(password.length<8){setMessage(ar?'اختر كلمة مرور من 8 أحرف على الأقل.':'Use at least 8 characters.');return;}
  if(password!==confirmPassword){setMessage(ar?'كلمتا المرور غير متطابقتين.':'Passwords do not match.');return;}
  setBusy(true);setMessage('');let created:User|null=null;
  try{
   const cred=await createUserWithEmailAndPassword(auth,preview.email,password);created=cred.user;
   await finishActivation(cred.user);
  }catch(e:unknown){
   const code=String((e as {code?:string;message?:string})?.code||'');
   const raw=String((e as Error)?.message||'');
   if(created){try{await deleteUser(created)}catch{}}
   if(code==='auth/email-already-in-use')setExistingMode(true);
   {const serverCode=raw.includes(':')?String(raw.split(':').pop()||'').trim():(/^[A-Z][A-Z0-9_]{3,}$/.test(raw)?raw:'');setMessage(ar?(AUTH_AR[code]||(serverCode?serverErrorLabel(serverCode,true):'تعذر إنشاء الحساب. تحقق من البيانات وحاول مرة أخرى.')):(AUTH_AR[code]||'Could not create account'));}
  }finally{setBusy(false)}
 };

 const finishMfaSignIn=async()=>{if(!mfaResolver)return;const clean=mfaCode.replace(/\s+/g,'');if(!/^\d{6}$/.test(clean)){setMessage(ar?'اكتب رمز التطبيق المكوّن من 6 أرقام (من تطبيق المصادقة في جوالك).':'Enter the 6-digit Authenticator code.');return;}const hint=mfaResolver.hints.find(h=>h.factorId===TotpMultiFactorGenerator.FACTOR_ID);if(!hint){setMessage(ar?'تطبيق المصادقة غير مربوط لهذا الحساب.':'No Authenticator factor is enrolled on this account.');return;}setBusy(true);setMessage('');try{const assertion=TotpMultiFactorGenerator.assertionForSignIn(hint.uid,clean);const cred=await mfaResolver.resolveSignIn(assertion);setMfaResolver(null);setMfaCode('');if(activationToken)await finishActivation(cred.user);}catch(e:unknown){const code=String((e as {code?:string})?.code||'');setMessage(code==='auth/invalid-verification-code'?(ar?'الرمز غير صحيح أو انتهت مدته. جرّب الرمز الحالي في التطبيق.':'The code is invalid or expired. Use the current code from your app.'):(ar?'تعذر إكمال التحقق بخطوتين. حاول مرة أخرى.':'Could not complete two-step verification.'));}finally{setBusy(false)}};

 const reset=async()=>{if(!email.trim())return setMessage(ar?'أدخل البريد الإلكتروني أولًا':'Enter your email first');setBusy(true);setMessage('');try{const r=await fetch('/api/identity/password-reset/request',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:email.trim()})});if(!r.ok&&r.status!==202)throw new Error('REQUEST_FAILED');setMessage(ar?'تم إرسال طلب تعيين كلمة مرور جديدة إلى المدير المسؤول. لن يُرسل النظام بريد استعادة تلقائيًا؛ سيصلك رابط آمن أو QR من مدير الجهة بعد اعتماده.':'Your password reset request was sent to the responsible administrator. No automatic recovery email is sent.');}catch{setMessage(ar?'تعذر إرسال الطلب الآن. تحقق من الاتصال وحاول مرة أخرى.':'Could not submit the reset request. Try again.');}finally{setBusy(false)}};

 if(mfaResolver)return <main className="mz-bp-login min-h-screen bg-[#F8F5ED] grid place-items-center p-5" dir={ar?'rtl':'ltr'}><div className="mz-login-book w-full max-w-md"><div className="mz-login-head text-center"><div className="mz-bp-login-brand flex justify-center"><MizanLogo language={language}/></div><div className="mizan-kicker mt-7">{ar?'تحقق بخطوتين':'TWO-STEP VERIFICATION'}</div><h1 className="text-3xl font-black mt-2 text-[#17352D]">{ar?'رمز التطبيق':'Authenticator code'}</h1><p className="text-xs text-[color:var(--muted)] mt-2 leading-6">{ar?'افتح تطبيق المصادقة في جوالك (مثل Google Authenticator) واكتب الأرقام الستة الظاهرة فيه.':'Open Google Authenticator and enter the current 6-digit code.'}</p></div><div className="mizan-surface mz-bp-login-card p-6 mt-7"><label className="block"><span className="text-sm font-black text-[#3f4642]">{ar?'رمز التحقق':'Verification code'}</span><div className="relative mt-2"><KeyRound className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[#6a6f6c] pointer-events-none"/><input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mfaCode} onChange={e=>setMfaCode(e.target.value.replace(/\D/g,'').slice(0,6))} onKeyDown={e=>e.key==='Enter'&&void finishMfaSignIn()} className="mizan-input mizan-input-icon-start text-center tracking-[0.3em] font-black" dir="ltr"/></div></label>{message&&<div className="mt-4 rounded-xl bg-[#f3f1eb] px-3 py-2.5 text-xs font-semibold">{message}</div>}<Button size="lg" className="mz-bp-cta w-full mt-6 min-h-14" disabled={busy||mfaCode.length!==6} onClick={()=>void finishMfaSignIn()} icon={<ShieldCheck className="w-4 h-4"/>}>{busy?'…':ar?'تحقق وادخل':'Verify & sign in'}</Button><button type="button" onClick={()=>{setMfaResolver(null);setMfaCode('');setMessage('')}} className="w-full min-h-11 mt-3 text-xs font-bold text-[#45675b]">{ar?'العودة لتسجيل الدخول':'Back to sign in'}</button>{DEMO_AVAILABLE&&<DemoEntry ar={ar}/>}</div></div></main>;

 const activating=Boolean(activationToken&&preview);
 const title=activating?(ar?'فعّل حسابك':'Activate your account'):(ar?'تسجيل الدخول':'Sign in');
 const subtitle=activating
  ?(ar?'اختر كلمة مرورك — لا يراها أحد غيرك.':'This invitation is bound to this email and competition only. You choose your password; the manager never sees it.')
  :(ar?'أدخل بريدك وكلمة المرور.':'Identity and tenant permissions are enforced before operational access.');

 return <main className="mz-bp-login min-h-screen bg-[#F8F5ED] grid place-items-center p-5" dir={ar?'rtl':'ltr'}><div className="mz-login-book w-full max-w-md">
  <div className="mz-login-head text-center"><div className="mz-bp-login-brand flex justify-center"><MizanLogo language={language}/></div><div className="mizan-kicker mt-7">{activating?(ar?'دعوة مسابقة':'COMPETITION INVITATION'):(ar?'وصول محمي':'Secure access')}</div><h1 className="text-3xl font-black mt-2 text-[#17352D]">{title}</h1><p className="text-base text-[color:var(--muted)] mt-2 leading-7">{subtitle}</p></div>
  <div className="mizan-surface mz-bp-login-card p-6 mt-7">
   {previewLoading?<div className="py-8 text-center text-xs font-bold text-[color:var(--muted)]">{ar?'جارٍ قراءة الدعوة…':'Reading invitation…'}</div>:<>
    <label className="block"><span className="text-sm font-black text-[#3f4642]">{ar?'البريد الإلكتروني':'Email'}</span><div className="relative mt-2"><Mail className="w-5 h-5 absolute start-3 top-1/2 -translate-y-1/2 text-[#6a6f6c] pointer-events-none"/><input type="email" dir="ltr" lang="en" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} readOnly={activating} onChange={e=>setEmail(e.target.value)} className={`mizan-input mizan-input-icon-start text-sm text-left ${activating?'bg-[#f5f4ef] text-[#4f5551]':''}`} style={{unicodeBidi:'plaintext'}}/></div></label>
    {activating&&<div className="mt-3 rounded-xl bg-[var(--emerald-soft)] px-3 py-2.5 text-xs font-bold text-[color:var(--emerald)]"><KeyRound className="inline w-3.5 h-3.5 me-1.5"/>{ar?`الدعوة باسم ${preview?.displayName||''} · الصلاحية تخص هذه المسابقة فقط`:`Invitation for ${preview?.displayName||''} · access is limited to this competition`}</div>}
    <label className="block mt-4"><span className="text-sm font-black text-[#3f4642]">{activating&&!existingMode?(ar?'اختر كلمة المرور':'Choose password'):(ar?'كلمة المرور':'Password')}</span><div className="relative mt-2"><LockKeyhole className="w-5 h-5 absolute start-3 top-1/2 -translate-y-1/2 text-[#6a6f6c] pointer-events-none"/><input type="password" autoComplete={activating&&!existingMode?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} onKeyDown={e=>e.key==='Enter'&&(activating&&!existingMode?createInvitedAccount():signIn())} className="mizan-input mizan-input-icon-start min-h-14 text-base"/></div></label>
    {activating&&!existingMode&&<label className="block mt-4"><span className="text-sm font-black text-[#3f4642]">{ar?'تأكيد كلمة المرور':'Confirm password'}</span><div className="relative mt-2"><LockKeyhole className="w-5 h-5 absolute start-3 top-1/2 -translate-y-1/2 text-[#6a6f6c] pointer-events-none"/><input type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} onKeyDown={e=>e.key==='Enter'&&createInvitedAccount()} className="mizan-input mizan-input-icon-start min-h-14 text-base"/></div></label>}
    {message&&<div className="mt-4 rounded-xl bg-[#f3f1eb] px-3 py-2.5 text-xs font-semibold break-words">{message}</div>}
    <Button size="lg" className="mz-bp-cta w-full mt-6 min-h-14" disabled={busy||!email||!password||(activating&&!existingMode&&!confirmPassword)} onClick={()=>void(activating&&!existingMode?createInvitedAccount():signIn())} icon={<ShieldCheck className="w-5 h-5"/>}>{busy?'…':activating&&!existingMode?(ar?'إنشاء حسابي وتفعيله':'Create & activate my account'):(ar?'دخول':'Sign in')}</Button>
    {!activating&&<LinkedSignInButtons ar={ar} disabled={busy}/>}
    {sso&&ssoOffered(isAppleNativeShell())&&<Button size="lg" variant="secondary" className="w-full mt-3 min-h-14" disabled={busy} onClick={()=>void signInWithSso()}>{ar?`الدخول عبر ${sso.displayName}`:`Sign in with ${sso.displayName}`}</Button>}
    {activating&&<button onClick={()=>{setExistingMode(v=>!v);setPassword('');setConfirmPassword('');setMessage('')}} className="w-full min-h-11 mt-3 text-xs font-bold text-[#45675b]">{existingMode?(ar?'هذا أول حساب لي — اختر كلمة مرور جديدة':'This is my first account — choose a new password'):(ar?'لدي حساب بهذا البريد':'I already have an account with this email')}</button>}
    {(!activating||existingMode)&&<button onClick={reset} className="w-full min-h-12 mt-2 text-sm font-bold text-[#45675b]">{ar?'نسيت كلمة المرور؟':'Forgot password?'}</button>}
    {DEMO_AVAILABLE&&<DemoEntry ar={ar}/>}
   </>}
  </div>
 </div></main>
}
