/**
 * «حسابٌ واحد» في المتصفح والتطبيق: نداءات الخادم وجسر ورقة الدخول في تطبيق iPhone.
 *
 * - في المتصفح: الخادم يعيد رابط المزوّد و`bind` (سرٌّ لهذا التبويب). نحفظ `bind` في sessionStorage
 *   ثم ننتقل؛ صفحة العودة تقرؤه وتمحوه، فعودةٌ مزروعة في متصفحٍ آخر لا تكتمل.
 * - في تطبيق iPhone (iOS 17.4+): الصفحة تولّد verifier وتسجّل challenge = SHA-256(verifier) عند الخادم،
 *   ثم تطلب من التطبيق فتح ورقة ASWebAuthenticationSession. الورقة تعيد كودًا لمرة واحدة لا يُصرف إلا
 *   مع الـverifier الذي بقي في هذه الصفحة.
 * - Android وتطبيق Mac ونسخ iPhone الأقدم: لا أزرار.
 * - الدخول ينتهي برمز Firebase مخصّص للحساب القائم نفسه (signInWithCustomToken)، فيكمل الدخول المعتاد.
 */
import {
  IDENTITY_BIND_STORAGE_KEY,
  IDENTITY_PROVIDERS,
  IDENTITY_TICKET_STORAGE_KEY,
  LINKED_PROVIDERS_STORAGE_KEY,
  IDENTITY_TOKEN_PATTERN,
  isIdentityOutcome,
  isIdentityProvider,
  type IdentityOutcome,
  type IdentityProvider,
} from '../../shared/linked-sign-in';

export type IdentitySurface = 'web' | 'ios-sheet' | 'none';
export type IdentityEnv = { userAgent: string; capacitorNative: boolean; macShell: boolean; iosSheetBridge: boolean; demo: boolean };

/** أين تظهر الأزرار. دالة نقية تُختبر بلا متصفح. */
export function identitySurface(env: IdentityEnv): IdentitySurface {
  if (env.demo) return 'none';
  if (env.macShell) return 'none';
  if (env.iosSheetBridge && env.capacitorNative) return 'ios-sheet';
  /* Android، ونسخ iPhone الأقدم (بلا الجسر): لا ورقة آمنة، فلا أزرار. */
  if (env.capacitorNative) return 'none';
  return 'web';
}

type WebkitWindow = Window & {
  webkit?: { messageHandlers?: { mizanIdentity?: { postMessage: (body: unknown) => void }; nativeShell?: unknown } };
  Capacitor?: { isNativePlatform?: () => boolean };
  __mizanMacShell?: boolean;
};

export function currentIdentityEnv(demo = false): IdentityEnv {
  if (typeof window === 'undefined') return { userAgent: '', capacitorNative: false, macShell: false, iosSheetBridge: false, demo };
  const w = window as WebkitWindow;
  let capacitorNative = false;
  try { capacitorNative = !!w.Capacitor?.isNativePlatform?.(); } catch { capacitorNative = false; }
  return {
    userAgent: navigator.userAgent || '',
    capacitorNative,
    macShell: w.__mizanMacShell === true,
    iosSheetBridge: !!w.webkit?.messageHandlers?.mizanIdentity,
    demo,
  };
}

/** ما يحمله العنوان بعد العودة من المزوّد: `/?idp=<outcome>&provider=<p>[&kind=link]`. */
export type IdentityReturn = { outcome: IdentityOutcome; provider: IdentityProvider | null; kind: 'signin' | 'link' };

export function parseIdentityReturn(search: string): IdentityReturn | null {
  const params = new URLSearchParams(search);
  const outcome = params.get('idp');
  if (!isIdentityOutcome(outcome)) return null;
  const provider = params.get('provider');
  return { outcome, provider: isIdentityProvider(provider) ? provider : null, kind: params.get('kind') === 'link' ? 'link' : 'signin' };
}

/** يُزيل معاملات العودة من العنوان دون إعادة تحميل. */
export function stripIdentityReturn(location: Location, history: History) {
  const url = new URL(location.href);
  for (const key of ['idp', 'provider', 'kind']) url.searchParams.delete(key);
  history.replaceState(history.state, '', url.pathname + (url.search ? url.search : '') + url.hash);
}

/* ---------- علم الجهاز: أيّ المزوّدين مربوطٌ بحسابٍ دخل من هذا الجهاز ---------- */

type FlagStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null | undefined;
const deviceStorage = (): FlagStorage => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

/** يقرأ العلم ويُسقط كل ما ليس اسم مزوّدٍ معروف. */
export function readLinkedProviders(storage: FlagStorage = deviceStorage()): IdentityProvider[] {
  if (!storage) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(storage.getItem(LINKED_PROVIDERS_STORAGE_KEY) || '[]'); } catch { return []; }
  if (!Array.isArray(parsed)) return [];
  const names: unknown[] = parsed;
  return IDENTITY_PROVIDERS.filter(p => names.includes(p));
}

/** يكتب العلم: مصفوفة أسماء مزوّدين فقط؛ والقائمة الفارغة تمحو المفتاح. */
export function writeLinkedProviders(providers: readonly unknown[], storage: FlagStorage = deviceStorage()): IdentityProvider[] {
  const clean = IDENTITY_PROVIDERS.filter(p => providers.includes(p));
  if (!storage) return clean;
  try {
    if (clean.length) storage.setItem(LINKED_PROVIDERS_STORAGE_KEY, JSON.stringify(clean));
    else storage.removeItem(LINKED_PROVIDERS_STORAGE_KEY);
  } catch { /* تخزينٌ ممتلئ أو محظور: لا أزرار، وهذا هو الوضع الآمن */ }
  return clean;
}

export const rememberLinkedProvider = (provider: IdentityProvider, storage: FlagStorage = deviceStorage()) =>
  writeLinkedProviders([...readLinkedProviders(storage), provider], storage);
export const forgetLinkedProvider = (provider: IdentityProvider, storage: FlagStorage = deviceStorage()) =>
  writeLinkedProviders(readLinkedProviders(storage).filter(p => p !== provider), storage);
/** بعد تحميل قائمة روابط الحساب المسجَّل: العلم يطابقها تمامًا. */
export const syncLinkedProviders = (links: readonly { provider?: unknown }[], storage: FlagStorage = deviceStorage()) =>
  writeLinkedProviders(links.map(l => l?.provider), storage);

/** أزرار شاشة الدخول: مفعّلٌ في الخادم ومربوطٌ في هذا الجهاز معًا. */
export function loginButtonProviders(enabled: Partial<Record<IdentityProvider, boolean>>, linkedOnDevice: readonly IdentityProvider[]): IdentityProvider[] {
  return IDENTITY_PROVIDERS.filter(p => enabled[p] === true && linkedOnDevice.includes(p));
}

export type StoredTicket = { ticket: string; kind: 'signin' | 'link'; provider: IdentityProvider };

/** تذكرة صفحة العودة: تُقرأ مرة واحدة وتُمحى فورًا. */
export function takeStoredTicket(storage: Storage | null): StoredTicket | null {
  if (!storage) return null;
  let raw: string | null = null;
  try { raw = storage.getItem(IDENTITY_TICKET_STORAGE_KEY); storage.removeItem(IDENTITY_TICKET_STORAGE_KEY); } catch { return null; }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!IDENTITY_TOKEN_PATTERN.test(String(parsed?.ticket || ''))) return null;
    if (!isIdentityProvider(parsed?.provider)) return null;
    return { ticket: parsed.ticket, kind: parsed.kind === 'link' ? 'link' : 'signin', provider: parsed.provider };
  } catch { return null; }
}

const base64url = (bytes: Uint8Array) => { let text = ''; for (const byte of bytes) text += String.fromCharCode(byte); return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

export async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const verifier = base64url(bytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
}

export type IdentityApiResult = { ok: boolean; status: number; data: any };

async function call(method: string, path: string, headers: Record<string, string>, body?: unknown): Promise<IdentityApiResult> {
  try {
    const res = await fetch(path, { method, credentials: 'same-origin', cache: 'no-store', headers: { ...headers, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    let data: any = {};
    try { data = await res.json(); } catch { data = {}; }
    return { ok: res.ok, status: res.status, data };
  } catch { return { ok: false, status: 0, data: { code: 'failed' } }; }
}

export const bearer = (token?: string | null): Record<string, string> => (token ? { authorization: `Bearer ${token}` } : {});
export const fetchIdentityProviders = () => call('GET', '/api/auth/identity/providers', {});
export const fetchIdentityLinks = (token: string) => call('GET', '/api/auth/identity/links', bearer(token));
export const unlinkIdentity = (provider: IdentityProvider, token: string) => call('DELETE', `/api/auth/identity/links/${provider}`, bearer(token));
export const redeemIdentityTicket = (ticket: string, verifier?: string) => call('POST', '/api/auth/identity/redeem', {}, verifier ? { ticket, verifier } : { ticket });
export const confirmIdentityLink = (ticket: string, token: string, verifier?: string) => call('POST', '/api/auth/identity/link/confirm', bearer(token), verifier ? { ticket, verifier } : { ticket });

/** رمز النتيجة من ردّ الخادم. */
export function outcomeOf(result: IdentityApiResult): IdentityOutcome {
  const code = result.data?.outcome || result.data?.code;
  if (isIdentityOutcome(code)) return code;
  if (result.status === 429) return 'too-many';
  return 'failed';
}

export type IdentityStartResult =
  | { kind: 'navigating' }
  | { kind: 'outcome'; outcome: IdentityOutcome }
  | { kind: 'native-ticket'; ticket: string; verifier: string };

const NATIVE_EVENT = 'mizan-identity';
const NATIVE_WAIT_MS = 10 * 60 * 1000;

/** يفتح ورقة الدخول في تطبيق iPhone وينتظر الكود أو الخطأ منها. */
function openIosSheet(challenge: string): Promise<{ code?: string; error?: string }> {
  return new Promise((resolve) => {
    const handler = (window as WebkitWindow).webkit?.messageHandlers?.mizanIdentity;
    if (!handler) return resolve({ error: 'unavailable' });
    let settled = false;
    const finish = (value: { code?: string; error?: string }) => { if (settled) return; settled = true; window.removeEventListener(NATIVE_EVENT, listener as EventListener); clearTimeout(timer); resolve(value); };
    const listener = (event: CustomEvent) => {
      const detail = event.detail || {};
      if (detail.challenge !== challenge) return;
      const code = String(detail.code || '');
      if (IDENTITY_TOKEN_PATTERN.test(code)) finish({ code });
      else finish({ error: isIdentityOutcome(detail.error) ? detail.error : 'failed' });
    };
    const timer = setTimeout(() => finish({ error: 'expired' }), NATIVE_WAIT_MS);
    window.addEventListener(NATIVE_EVENT, listener as EventListener);
    try { handler.postMessage({ challenge }); } catch { finish({ error: 'unavailable' }); }
  });
}

/** يبدأ الدخول (بلا جلسة) أو الربط (برمز Firebase الحالي). */
export async function startIdentityFlow(kind: 'signin' | 'link', provider: IdentityProvider, options: { surface: IdentitySurface; token?: string }): Promise<IdentityStartResult> {
  if (options.surface === 'none') return { kind: 'outcome', outcome: 'unavailable' };
  const body: Record<string, unknown> = { provider };
  let pkce: { verifier: string; challenge: string } | null = null;
  if (options.surface === 'ios-sheet') { pkce = await createPkcePair(); body.native = { challenge: pkce.challenge }; }
  const started = await call('POST', `/api/auth/identity/${kind}/start`, kind === 'link' ? bearer(options.token) : {}, body);
  if (!started.ok) return { kind: 'outcome', outcome: outcomeOf(started) };
  if (pkce) {
    if (!started.data?.native) return { kind: 'outcome', outcome: 'failed' };
    const back = await openIosSheet(pkce.challenge);
    if (!back.code) return { kind: 'outcome', outcome: isIdentityOutcome(back.error) ? back.error : 'failed' };
    return { kind: 'native-ticket', ticket: back.code, verifier: pkce.verifier };
  }
  const url = String(started.data?.url || '');
  const bind = String(started.data?.bind || '');
  if (!/^https:\/\/(accounts\.google\.com|appleid\.apple\.com)\//.test(url) || !IDENTITY_TOKEN_PATTERN.test(bind)) return { kind: 'outcome', outcome: 'failed' };
  try { sessionStorage.setItem(IDENTITY_BIND_STORAGE_KEY, bind); } catch { return { kind: 'outcome', outcome: 'failed' }; }
  window.location.assign(url);
  return { kind: 'navigating' };
}
