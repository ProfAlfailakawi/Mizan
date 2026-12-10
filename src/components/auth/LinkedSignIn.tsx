import React, { useCallback, useEffect, useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, signInWithCustomToken } from 'firebase/auth';
import { Link2, Unlink } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useAppStore, IS_DEMO_SESSION } from '../../lib/store';
import {
  IDENTITY_PROVIDERS,
  IDENTITY_SUCCESS,
  identityMessage,
  identityMessageEn,
  type IdentityOutcome,
  type IdentityProvider,
} from '../../../shared/linked-sign-in';
import {
  confirmIdentityLink,
  currentIdentityEnv,
  fetchIdentityLinks,
  fetchIdentityProviders,
  forgetLinkedProvider,
  identitySurface,
  loginButtonProviders,
  outcomeOf,
  parseIdentityReturn,
  readLinkedProviders,
  redeemIdentityTicket,
  rememberLinkedProvider,
  startIdentityFlow,
  stripIdentityReturn,
  syncLinkedProviders,
  takeStoredTicket,
  unlinkIdentity,
} from '../../lib/linked-sign-in-client';

/*
 * «حسابٌ واحد»: الدخول بحساب أبل أو قوقل المربوط بحساب ميزان القائم، والربط من «حسابي».
 * الحساب يُنشأ كما هو اليوم؛ هذه الأزرار بابٌ آخر إليه لا أكثر. زرّ المزوّد لا يظهر في شاشة الدخول إلا إن
 * ضُبط في الخادم وكان مربوطًا من هذا الجهاز (علم «mizan.linkedProviders» المحلي: أسماء مزوّدين فقط).
 * Android وتطبيق Mac ونسخ iPhone قبل 17.4 والبيئة التجريبية: لا أزرار (src/lib/linked-sign-in-client.ts).
 */

const message = (ar: boolean, outcome: IdentityOutcome, provider?: IdentityProvider | null) => (ar ? identityMessage(outcome, provider) : identityMessageEn(outcome, provider));
const label = (ar: boolean, kind: 'signin' | 'link', provider: IdentityProvider) => {
  if (ar) return kind === 'signin' ? (provider === 'apple' ? 'الدخول بحساب أبل' : 'الدخول بحساب قوقل') : (provider === 'apple' ? 'اربط حساب أبل' : 'اربط حساب قوقل');
  return kind === 'signin' ? `Sign in with ${provider === 'apple' ? 'Apple' : 'Google'}` : `Link ${provider === 'apple' ? 'Apple' : 'Google'}`;
};

/** علامتا المزوّدَين كما يشترطانها: أبل بلون النص، وقوقل بألوانها الأربعة. */
export const ProviderMark: React.FC<{ provider: IdentityProvider }> = ({ provider }) => provider === 'apple'
  ? <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="currentColor"><path d="M16.37 12.62c-.02-2.2 1.8-3.26 1.88-3.31-1.02-1.5-2.61-1.7-3.18-1.72-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.87-.76-1.47.02-2.83.86-3.59 2.18-1.53 2.66-.39 6.59 1.1 8.75.73 1.05 1.6 2.24 2.74 2.2 1.1-.04 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.07 2.65-2.13.84-1.22 1.18-2.4 1.2-2.46-.03-.01-2.29-.88-2.3-3.53zM14.2 6.16c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.65-1.05 1.68-.92 2.67.97.08 1.96-.49 2.56-1.22z"/></svg>
  : <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5 shrink-0"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>;

const useSurface = () => identitySurface(currentIdentityEnv(IS_DEMO_SESSION));

/** يُكمل دخولًا بتذكرة: يصرفها الخادم برمز Firebase مخصّص للحساب القائم، ثم يُكمل Firebase الجلسة. */
async function finishSignIn(provider: IdentityProvider, ticket: string, verifier?: string): Promise<IdentityOutcome> {
  const result = await redeemIdentityTicket(ticket, verifier);
  const token = String(result.data?.customToken || '');
  if (!result.ok || !token) { const outcome = outcomeOf(result); if (outcome === 'not-linked') forgetLinkedProvider(provider); return outcome; }
  try { await signInWithCustomToken(auth, token); rememberLinkedProvider(provider); return 'signed-in'; } catch { return 'failed'; }
}

/** أزرار شاشة الدخول. لا تظهر إلا لمزوّدٍ مضبوطٍ في الخادم، مربوطٍ من هذا الجهاز، وعلى سطحٍ يدعمه. */
export const LinkedSignInButtons: React.FC<{ ar: boolean; disabled?: boolean }> = ({ ar, disabled }) => {
  const surface = useSurface();
  const [enabled, setEnabled] = useState<Record<IdentityProvider, boolean>>({ apple: false, google: false });
  const [busy, setBusy] = useState<IdentityProvider | null>(null);
  const [note, setNote] = useState<{ outcome: IdentityOutcome; provider: IdentityProvider | null } | null>(null);
  useEffect(() => {
    if (surface === 'none') return;
    let live = true;
    void fetchIdentityProviders().then(r => { if (live && r.ok) setEnabled({ apple: r.data?.apple === true, google: r.data?.google === true }); });
    return () => { live = false; };
  }, [surface]);
  const [onDevice, setOnDevice] = useState<IdentityProvider[]>(() => readLinkedProviders());
  const providers = loginButtonProviders(enabled, onDevice);
  if (surface === 'none' || !providers.length) return null;
  const go = async (provider: IdentityProvider) => {
    if (busy) return; setBusy(provider); setNote(null);
    const started = await startIdentityFlow('signin', provider, { surface });
    if (started.kind === 'navigating') return;
    const outcome = started.kind === 'native-ticket' ? await finishSignIn(provider, started.ticket, started.verifier) : started.outcome;
    if (outcome !== 'signed-in') setNote({ outcome, provider });
    setOnDevice(readLinkedProviders());
    setBusy(null);
  };
  return <div className="mt-4" data-testid="linked-sign-in">
    <div className="flex items-center gap-3 text-xs font-bold text-[color:var(--muted)]" aria-hidden="true"><span className="h-px flex-1 bg-[var(--line)]" />{ar ? 'أو' : 'or'}<span className="h-px flex-1 bg-[var(--line)]" /></div>
    <div className="mz-idp-row mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${providers.length}, minmax(0, 1fr))` }}>
      {providers.map(provider => <button key={provider} type="button" disabled={disabled || !!busy} onClick={() => void go(provider)} data-provider={provider}
        className="mizan-btn mizan-btn-outline min-h-12 w-full inline-flex items-center justify-center gap-2 px-3 text-sm font-semibold whitespace-nowrap disabled:opacity-45">
        <ProviderMark provider={provider} /><span className="truncate">{busy === provider ? '…' : label(ar, 'signin', provider)}</span>
      </button>)}
    </div>
    <p className="mz-idp-hint mt-2 text-center text-xs text-[color:var(--muted)] leading-6">{ar ? 'يدخل بالحساب المربوط من هذا الجهاز، ولا يُنشئ حسابًا جديدًا.' : 'Signs in to the account linked on this device. It never creates a new account.'}</p>
    {note && <p role="alert" className="mt-2 rounded-xl bg-[var(--surface-soft)] px-3 py-2.5 text-xs font-semibold leading-6">{message(ar, note.outcome, note.provider)}</p>}
  </div>;
};

type Shown = { outcome: IdentityOutcome; provider: IdentityProvider | null };
let returnHandled: Promise<Shown | null> | null = null;
/** يُعالَج العائد مرةً واحدة في عمر الصفحة (ولو رُكّب المكوّن مرتين). */
function handleIdentityReturn(): Promise<Shown | null> {
  if (returnHandled) return returnHandled;
  returnHandled = (async () => {
    if (typeof window === 'undefined') return null;
    const back = parseIdentityReturn(window.location.search);
    if (!back) return null;
    stripIdentityReturn(window.location, window.history);
    if (back.outcome !== 'continue') return { outcome: back.outcome, provider: back.provider };
    const stored = takeStoredTicket(window.sessionStorage);
    if (!stored) return { outcome: 'expired', provider: back.provider };
    let outcome: IdentityOutcome;
    if (stored.kind === 'signin') outcome = await finishSignIn(stored.provider, stored.ticket);
    else {
      await auth.authStateReady();
      const user = auth.currentUser;
      outcome = user ? outcomeOf(await confirmIdentityLink(stored.ticket, await user.getIdToken())) : 'session-ended';
      if (outcome === 'linked' || outcome === 'already-linked') rememberLinkedProvider(stored.provider);
    }
    return outcome === 'signed-in' ? null : { outcome, provider: stored.provider };
  })();
  return returnHandled;
}

/**
 * ما يعود من صفحة المزوّد إلى `/?idp=…`: تذكرة دخولٍ تُصرف، أو تذكرة ربطٍ تُؤكَّد بجلسة الحساب نفسه،
 * أو نتيجةٌ تُعرض. يُركَّب مرةً في أعلى التطبيق (src/main.tsx).
 */
export const IdentityReturnNotice: React.FC = () => {
  const { language } = useAppStore(); const ar = language === 'ar';
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(() => {
    let live = true;
    void handleIdentityReturn().then(result => { if (live && result) setShown(result); });
    return () => { live = false; };
  }, []);
  if (!shown) return null;
  const good = IDENTITY_SUCCESS.includes(shown.outcome);
  return <div role={good ? 'status' : 'alert'} dir={ar ? 'rtl' : 'ltr'} className="fixed inset-x-3 z-[210] mx-auto max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-[var(--shadow-4)]" style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }} data-testid="identity-return-notice">
    <p className="text-sm font-semibold leading-7">{message(ar, shown.outcome, shown.provider)}</p>
    <button type="button" onClick={() => setShown(null)} className="mt-2 min-h-11 w-full rounded-xl bg-[var(--surface-soft)] text-xs font-black">{ar ? 'حسنًا' : 'OK'}</button>
  </div>;
};

type LinkRow = { provider: IdentityProvider; label: string; linkedAt: string; lastUsedAt: string | null };

/** قسم «الدخول بحساب أبل أو قوقل» في «حسابي». */
export const LinkedAccountsSection: React.FC = () => {
  const { language } = useAppStore(); const ar = language === 'ar';
  const surface = useSurface();
  const [state, setState] = useState<{ available: boolean; reason?: string; providers: Record<IdentityProvider, boolean>; links: LinkRow[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ outcome: IdentityOutcome; provider: IdentityProvider | null } | null>(null);
  const [reauthFor, setReauthFor] = useState<IdentityProvider | null>(null);
  const [password, setPassword] = useState('');
  const [confirmUnlink, setConfirmUnlink] = useState<IdentityProvider | null>(null);
  const usesPassword = Boolean(auth.currentUser?.providerData.some(p => p.providerId === 'password'));

  const load = useCallback(async () => {
    const user = auth.currentUser; if (!user) return;
    const r = await fetchIdentityLinks(await user.getIdToken());
    if (!r.ok) { setState(null); return; }
    const links: LinkRow[] = Array.isArray(r.data?.links) ? r.data.links : [];
    syncLinkedProviders(links);
    setState({ available: r.data?.available === true, reason: r.data?.reason, providers: { apple: r.data?.providers?.apple === true, google: r.data?.providers?.google === true }, links });
  }, []);
  useEffect(() => { if (surface !== 'none') void load(); }, [surface, load]);

  if (surface === 'none' || !state) return null;
  const offered = IDENTITY_PROVIDERS.filter(p => state.providers[p]);
  if (!offered.length && !state.links.length) return null;

  const link = async (provider: IdentityProvider, withPassword?: string) => {
    const user = auth.currentUser; if (!user || busy) return;
    setBusy(true); setNote(null);
    try {
      if (withPassword) {
        if (!user.email) { setNote({ outcome: 'reauth-required', provider }); return; }
        try { await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, withPassword)); }
        catch { setNote({ outcome: 'failed', provider }); return; }
        setPassword(''); setReauthFor(null);
      }
      const started = await startIdentityFlow('link', provider, { surface, token: await user.getIdToken(Boolean(withPassword)) });
      if (started.kind === 'navigating') return;
      if (started.kind === 'outcome') {
        if (started.outcome === 'reauth-required') { setReauthFor(provider); setNote(usesPassword ? null : { outcome: 'session-ended', provider }); return; }
        setNote({ outcome: started.outcome, provider }); return;
      }
      const confirmed = await confirmIdentityLink(started.ticket, await user.getIdToken(), started.verifier);
      const outcome = outcomeOf(confirmed);
      if (outcome === 'linked' || outcome === 'already-linked') rememberLinkedProvider(provider);
      setNote({ outcome, provider });
      await load();
    } finally { setBusy(false); }
  };
  const unlink = async (provider: IdentityProvider) => {
    const user = auth.currentUser; if (!user || busy) return;
    setBusy(true); setNote(null);
    try {
      const r = await unlinkIdentity(provider, await user.getIdToken());
      const outcome = outcomeOf(r);
      if (outcome === 'unlinked') forgetLinkedProvider(provider);
      setNote({ outcome, provider }); setConfirmUnlink(null); await load();
    }
    finally { setBusy(false); }
  };

  return <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface-soft)] p-4 space-y-3" data-testid="linked-accounts">
    <div>
      <h3 className="font-black text-sm">{ar ? 'الدخول بحساب أبل أو قوقل' : 'Sign in with Apple or Google'}</h3>
      <p className="text-xs text-[color:var(--muted)] leading-6 mt-1">{ar ? 'اربط حسابك في أبل أو قوقل لتدخل به بنقرة. لا يتغيّر بذلك دورك ولا صلاحياتك، ويُلغى الربط تلقائيًا عند تغيير كلمة المرور.' : 'Link Apple or Google to sign in with one tap. Your role and permissions do not change, and links are removed when your password changes.'}</p>
    </div>
    {!state.available && <p className="text-xs font-semibold leading-6">{state.reason === 'excluded' ? message(ar, 'excluded') : state.reason === 'mfa-protected' ? message(ar, 'mfa-protected') : message(ar, 'unavailable')}</p>}
    {state.available && IDENTITY_PROVIDERS.map(provider => {
      const row = state.links.find(l => l.provider === provider);
      if (!row && !state.providers[provider]) return null;
      return <div key={provider} className="flex items-center gap-3 rounded-xl bg-[var(--surface)] border border-[var(--line)] px-3 py-2">
        <ProviderMark provider={provider} />
        <div className="min-w-0 flex-1"><div className="text-sm font-bold truncate">{row ? row.label : (ar ? (provider === 'apple' ? 'حساب أبل' : 'حساب قوقل') : provider === 'apple' ? 'Apple' : 'Google')}</div><div className="text-xs text-[color:var(--muted)]">{row ? (ar ? 'مربوط' : 'Linked') : (ar ? 'غير مربوط' : 'Not linked')}</div></div>
        {row
          ? (confirmUnlink === provider
            ? <button type="button" disabled={busy} onClick={() => void unlink(provider)} className="mizan-btn mizan-btn-danger min-h-11 px-3 text-xs font-black whitespace-nowrap">{ar ? 'تأكيد الإلغاء' : 'Confirm'}</button>
            : <button type="button" disabled={busy} onClick={() => setConfirmUnlink(provider)} className="mizan-btn mizan-btn-ghost min-h-11 px-3 text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap"><Unlink className="w-4 h-4" aria-hidden="true" />{ar ? 'إلغاء الربط' : 'Unlink'}</button>)
          : <button type="button" disabled={busy} onClick={() => void link(provider)} className="mizan-btn mizan-btn-secondary min-h-11 px-3 text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap"><Link2 className="w-4 h-4" aria-hidden="true" />{ar ? 'ربط' : 'Link'}</button>}
      </div>;
    })}
    {reauthFor && usesPassword && <div className="space-y-2">
      <label className="block space-y-1.5"><span className="text-xs font-bold">{message(ar, 'reauth-required', reauthFor)}</span>
        <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && password && void link(reauthFor, password)} className="mizan-input" dir="ltr" /></label>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => { setReauthFor(null); setPassword(''); }} className="mizan-btn mizan-btn-outline flex-1 min-h-11 text-xs font-black">{ar ? 'إلغاء' : 'Cancel'}</button>
        <button type="button" disabled={busy || !password} onClick={() => void link(reauthFor, password)} className="mizan-btn mizan-btn-primary flex-1 min-h-11 text-xs font-black">{label(ar, 'link', reauthFor)}</button>
      </div>
    </div>}
    {note && <p role={IDENTITY_SUCCESS.includes(note.outcome) ? 'status' : 'alert'} className="text-xs font-semibold leading-6">{message(ar, note.outcome, note.provider)}</p>}
  </section>;
};
