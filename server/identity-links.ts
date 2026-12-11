/**
 * ── «حسابٌ واحد»: ربط حساب أبل أو قوقل بحساب ميزان القائم، والدخول به ─────────────
 *
 * حساب ميزان يُنشأ كما هو اليوم: دعوةٌ يعتمدها مدير الجهة، ثم تفعيلٌ ببريد الدعوة وكلمة مرور.
 * حساب أبل أو قوقل **يُربط** بحسابٍ قائم بيد صاحبه وهو داخل، ثم يصير بابًا آخر إلى الحساب
 * نفسه (حساب Firebase نفسه، بالمعرّف uid نفسه). الدور والصلاحيات تُقرأ من سجل الهويات كما هي،
 * فلا يتغيّر بالربط شيءٌ من التحكيم أو الدرجات أو القرعة أو الاعتراضات. هويةٌ غير مربوطة تُرفض
 * («غير مربوط») ولا تُنشئ حسابًا أبدًا — لا في ميزان ولا في Firebase.
 *
 *   ما يُعرض في شاشة الدخول:    GET    /api/auth/identity/providers
 *   الدخول (بلا جلسة):          POST   /api/auth/identity/signin/start      {provider, native?}
 *   الربط (بجلسة حديثة):        POST   /api/auth/identity/link/start        {provider, native?}
 *   ورقة التطبيق (آيفون):       GET    /api/auth/identity/app/start?challenge=…
 *   العودة من أبل أو قوقل:      GET    /api/auth/identity/:provider/return   (صفحة تقرأ «#» ثم ترسله)
 *                                POST   /api/auth/identity/:provider/complete {state, id_token, bind}
 *   إكمال الدخول:               POST   /api/auth/identity/redeem            {ticket, verifier?}
 *   إكمال الربط (بجلسة):        POST   /api/auth/identity/link/confirm      {ticket, verifier?}
 *   حساباتي المربوطة:           GET    /api/auth/identity/links
 *   إلغاء الربط:                DELETE /api/auth/identity/links/:provider
 *   نهاية ورقة التطبيق:         GET    /app-handoff/done
 *
 * القرارات:
 *  - لماذا لا نربط بأدوات Firebase نفسها (linkWithPopup / signInWithPopup)؟ لأن signInWithPopup
 *    بهويةٍ غير مربوطة **يُنشئ** مستخدمًا في Firebase، ولأن Firebase يطابق بالبريد في إعداد «حساب
 *    واحد لكل بريد» (قوقل مزوّدٌ موثوق يستولي على حساب كلمة مرورٍ ببريدٍ غير موثَّق). وكلاهما ممنوع
 *    هنا. فالخادم يفحص رمز الهوية بنفسه، ويطابق بـsha256(provider|sub) وحده، ثم يُصدر رمز دخولٍ مخصّصًا
 *    (custom token) لمستخدم Firebase القائم نفسه. لا يُكتب في سجل Firebase بريدٌ ولا مزوّدٌ جديد.
 *  - OpenID Connect بلا سرّ عميل: رمز الهوية يعود في «#» العنوان (قوقل response_type=id_token، وأبل
 *    «code id_token» بلا نطاقات مع response_mode=fragment). الـcode الذي ترسله أبل لا يُبدَّل أبدًا.
 *  - الفحص: التوقيع بمفاتيح المزوّد المعلنة (RS256 وحده)، والمُصدِر، والمستلم، وazp، والعمر (15 دقيقة
 *    على الأكثر)، والـnonce بمقارنة ثابتة الزمن. لا يُحفظ أي رمز ولا يُسجَّل.
 *  - **لا مطابقة بالبريد أبدًا**: بريد أبل أو قوقل لا يُقارَن ببريد أي حساب، ولا يُكتب في Firebase،
 *    ولا يصل إلى رمز الجلسة (رمز Firebase يحمل بريد الحساب نفسه). بريدٌ يطابق بريد المالك لا يفتح شيئًا.
 *  - Firebase Hosting يحذف كل الكعكات إلا `__session`، فالحالة والـnonce لمرةٍ واحدة وعشر دقائق، ومربوطان
 *    بسرٍّ (bind) يحفظه التبويب الذي بدأ في sessionStorage.
 *  - نتيجة الإكمال «تذكرة» لمرةٍ واحدة ودقيقتين. في التطبيق تُربط بتحدّي PKCE لا يملك verifier له إلا
 *    الصفحة التي بدأت، وتعود في «#» عنوان https لنطاقنا لا يلتقطه إلا تطبيقنا (webcredentials).
 *  - الربط يشترط دخولًا خلال عشر دقائق (auth_time في رمز Firebase)؛ وإلا تطلب الواجهة كلمة المرور
 *    (reauthenticate من Firebase نفسه، بحدود محاولاته).
 *  - لا يُربط: أدوار إدارة المنصة (super_admin وoperator_*)، وكل حسابٍ يشترط له النشر التحقق بخطوتين،
 *    وكل حسابٍ سجّل عاملًا ثانيًا. الدخول بالربط لا يحمل عاملًا ثانيًا، فلا يُفتح به ما يحميه.
 *  - هويةٌ واحدة لحسابٍ واحد، وهويةٌ واحدة لكل مزوّد في الحساب. الفحص والكتابة متزامنان بلا await
 *    بينهما، والخادم نسخةٌ واحدة (‎--max-instances 1‎ في cloudbuild.yaml).
 *  - تغيير كلمة المرور أو إعادة تعيينها وحذف الحساب تُسقط الروابط: علامة إسقاطٍ تُكتب ثم تُحذف الروابط،
 *    وربطٌ أقدم من tokensValidAfterTime لمستخدم Firebase (يتقدّم مع كل تغيير لكلمة المرور) ساقطٌ ولو بقي.
 *  - كل ربطٍ وإلغاءٍ ودخولٍ ورفضٍ سطرٌ في سجل تدقيق الهويات، بلا معرّف مزوّدٍ ولا رمزٍ ولا بريد.
 *  - مطفأةٌ حتى يُضبط المزوّد (IDENTITY_GOOGLE_CLIENT_ID / IDENTITY_APPLE_SERVICES_ID): بلا ضبطٍ لا زرّ.
 */
import type { RequestHandler } from 'express';
import type { Express, Request, Response, NextFunction } from 'express-serve-static-core';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import {
  IDENTITY_APP_DONE_PATH,
  IDENTITY_PROVIDERS,
  IDENTITY_TOKEN_PATTERN,
  IDENTITY_VERIFIER_PATTERN,
  PROVIDER_NAME_EN,
  identityMessage,
  isIdentityProvider,
  type IdentityOutcome,
  type IdentityProvider,
} from '../shared/linked-sign-in';

export const IDENTITY_FLOW_TTL_MS = 10 * 60 * 1000;
export const IDENTITY_TICKET_TTL_MS = 2 * 60 * 1000;
/** دخولٌ أحدث من هذا يربط بلا إعادة كلمة المرور. */
export const IDENTITY_FRESH_LOGIN_MS = 10 * 60 * 1000;
const MAX_TRANSIENT = 5000;

const TOKEN = IDENTITY_TOKEN_PATTERN;
const VERIFIER = IDENTITY_VERIFIER_PATTERN;
const ID_TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const SUBJECT = /^[\x21-\x7e]{1,255}$/;

/* ── المزوّدان ───────────────────────────────────────────────────────────────── */
export type ProviderConfig = {
  id: IdentityProvider;
  clientId: string;
  authorizeUrl: string;
  jwksUrl: string;
  issuers: string[];
  responseType: string;
  scope: string;
  extraParams: Record<string, string>;
  /** للاختبار وحده: مفاتيح محلية بدل مفاتيح المزوّد المعلنة. */
  keys?: JWTVerifyGetKey;
};
export type ProviderSet = Partial<Record<IdentityProvider, ProviderConfig>>;

const GOOGLE_CLIENT_ID = /^[0-9]{6,}-[a-z0-9]+\.apps\.googleusercontent\.com$/;
const APPLE_SERVICES_ID = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const warned = new Set<string>();
const warnOnce = (key: string, text: string) => { if (!warned.has(key)) { warned.add(key); console.warn(`[identity] ${text}`); } };

/** المزوّدان من متغيّرات الخادم. ناقصٌ أو مشوّهٌ لا يُشغَّل (ويُنبَّه مرةً في السجل، بلا قيمة). */
export function providersFromEnv(env: Record<string, string | undefined> = process.env): ProviderSet {
  const set: ProviderSet = {};
  const googleId = String(env.IDENTITY_GOOGLE_CLIENT_ID || '').trim();
  if (googleId) {
    if (GOOGLE_CLIENT_ID.test(googleId)) {
      set.google = {
        id: 'google', clientId: googleId,
        authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
        issuers: ['https://accounts.google.com', 'accounts.google.com'],
        responseType: 'id_token', scope: 'openid email',
        extraParams: { response_mode: 'fragment', prompt: 'select_account' },
      };
    } else warnOnce('google', 'IDENTITY_GOOGLE_CLIENT_ID is not a web client ID: Google sign-in stays off.');
  }
  const servicesId = String(env.IDENTITY_APPLE_SERVICES_ID || '').trim();
  if (servicesId) {
    if (APPLE_SERVICES_ID.test(servicesId)) {
      set.apple = {
        id: 'apple', clientId: servicesId,
        authorizeUrl: 'https://appleid.apple.com/auth/authorize',
        jwksUrl: 'https://appleid.apple.com/auth/keys',
        issuers: ['https://appleid.apple.com'],
        /* بلا نطاقات (لا اسم ولا بريد) تسمح أبل بـ«#»؛ والـcode المرافق لا يُبدَّل أبدًا. */
        responseType: 'code id_token', scope: '',
        extraParams: { response_mode: 'fragment' },
      };
    } else warnOnce('apple', 'IDENTITY_APPLE_SERVICES_ID is not a Services ID: Apple sign-in stays off.');
  }
  return set;
}

/* ── العنوان الذي يُقبل عليه الرجوع ────────────────────────────────────────────── */
export const IDENTITY_OFFICIAL_ORIGINS = ['https://mizan-quran.web.app'];

/** المضيف كما رآه المتصفح: Firebase Hosting يمرّره في X-Forwarded-Host، والتشغيل المحلي في Host. */
export function requestHost(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  return (forwarded || String(req.get('host') || '')).trim().toLowerCase();
}

/** أصل العنوان المسجَّل عند أبل وقوقل لهذا الطلب، أو null. */
export function identityOriginFor(hostHeader: string, options: { production: boolean; env?: Record<string, string | undefined> }): string | null {
  const host = String(hostHeader || '').trim().toLowerCase();
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/.test(host)) return null;
  const hostname = host.replace(/:\d{1,5}$/, '');
  const env = options.env || process.env;
  const candidate = `https://${host}`;
  if (IDENTITY_OFFICIAL_ORIGINS.includes(candidate)) return candidate;
  const extra = String(env.IDENTITY_EXTRA_ORIGINS || '').split(',')
    .map(item => item.trim().toLowerCase().replace(/\/$/, ''))
    .filter(item => /^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/.test(item));
  if (extra.includes(candidate)) return candidate;
  /* التطوير المحلي وحده. */
  if (!options.production && (hostname === 'localhost' || hostname === '127.0.0.1')) return `http://${host}`;
  return null;
}
export const identityReturnUrl = (origin: string, provider: IdentityProvider) => `${origin}/api/auth/identity/${provider}/return`;

/* ── الحساب والمخزن (يحقنهما server.ts) ──────────────────────────────────────── */
/** حساب ميزان كما يحتاجه الربط. المعرّف هو uid مستخدم Firebase نفسه. */
export type IdentityAccount = {
  uid: string;
  name: string;
  /** حسابٌ فعّال في سجل الهويات بتخويلٍ فعّال واحد على الأقل، وغير معطَّل في Firebase. */
  active: boolean;
  /** false: لا يُربط (إدارة المنصة، أو تحقق بخطوتين مشروط). */
  linkable: boolean;
  /** عاملٌ ثانٍ مسجَّل في Firebase: الدخول بالربط يتجاوزه، فلا ربط ولا دخول به. */
  mfaEnrolled: boolean;
  /** tokensValidAfterTime لمستخدم Firebase (ms): يتقدّم مع كل تغيير لكلمة المرور أو إبطال للجلسات. */
  credentialsChangedAtMs: number;
};

export type IdentityLinkRecord = {
  /** `<provider>.<sha256(provider|sub)>`: لا معرّف خام ولا بريد. */
  id: string;
  provider: IdentityProvider;
  subHash: string;
  uid: string;
  label: string;
  linkedAt: string;
  linkedAtMs: number;
  lastUsedAt?: string;
};

/** مخزنٌ متزامن: لا await بين قراءةٍ وكتابة. */
export type IdentityStore = {
  getLink(id: string): IdentityLinkRecord | undefined;
  linksFor(uid: string): IdentityLinkRecord[];
  putLink(record: IdentityLinkRecord): void;
  deleteLink(id: string): boolean;
  revokedAt(uid: string): number;
  markRevoked(uid: string, atMs: number): void;
};

/** جلسة Firebase الموثّقة في الطلب. */
export type SessionInfo = { uid: string; authTimeMs: number; secondFactor: boolean };

export type AuditEntry = { uid?: string | null; provider: IdentityProvider; action: string; outcome: string };

export type IdentityDeps = {
  store: IdentityStore;
  production: boolean;
  sessionOf(req: Request): Promise<SessionInfo | null>;
  findAccount(uid: string): Promise<IdentityAccount | null>;
  /** رمز دخول Firebase مخصّص لمستخدمٍ قائم، بلا مطالبات إضافية. */
  mintSignInToken(uid: string): Promise<string>;
  audit(entry: AuditEntry): void;
  isDemoRequest?(req: Request): boolean;
  providers?: ProviderSet;
  env?: Record<string, string | undefined>;
  now?: () => number;
  limits?: Partial<IdentityRateLimits>;
};

export type IdentityRateLimits = {
  providers: number; signinStart: number; linkStart: number; appStart: number; returnPage: number;
  complete: number; redeemFailures: number; linkConfirm: number; links: number; unlink: number;
};
export const IDENTITY_RATE_LIMITS: IdentityRateLimits = {
  providers: 600, signinStart: 240, linkStart: 120, appStart: 240, returnPage: 300,
  complete: 300, redeemFailures: 60, linkConfirm: 120, links: 600, unlink: 120,
};

/* ── أدوات ────────────────────────────────────────────────────────────────────── */
const sha256hex = (text: string) => crypto.createHash('sha256').update(text).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('base64url');
export const pkceChallenge = (verifier: string) => crypto.createHash('sha256').update(verifier).digest('base64url');
const sameText = (a: string, b: string) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export const subjectHash = (provider: IdentityProvider, sub: string) => sha256hex(`${provider}|${sub}`);
export const linkId = (provider: IdentityProvider, subHash: string) => `${provider}.${subHash}`;
const noStore = (res: Response) => { res.setHeader('Cache-Control', 'no-store'); res.setHeader('Referrer-Policy', 'no-referrer'); };

/** ربطٌ قائم: الحساب فعّال، ويقبل الربط، وبلا عاملٍ ثانٍ، والربط أحدث من علامة الإسقاط ومن آخر تغييرٍ لكلمة المرور. */
export function linkIsLive(store: IdentityStore, link: IdentityLinkRecord | undefined, account: IdentityAccount | null): boolean {
  if (!link || !account || account.uid !== link.uid) return false;
  if (!account.linkable || account.mfaEnrolled) return false;
  const linkedAt = Number(link.linkedAtMs || 0);
  if (linkedAt <= Number(store.revokedAt(link.uid) || 0)) return false;
  if (linkedAt <= Number(account.credentialsChangedAtMs || 0)) return false;
  return true;
}

/* ── التحقق من رمز الهوية ──────────────────────────────────────────────────────── */
class IdentityFailure extends Error {}
const jwksCache = new Map<string, JWTVerifyGetKey>();
const keysFor = (provider: ProviderConfig): JWTVerifyGetKey => {
  if (provider.keys) return provider.keys;
  let set = jwksCache.get(provider.jwksUrl);
  if (!set) {
    set = createRemoteJWKSet(new URL(provider.jwksUrl), { timeoutDuration: 5000, cooldownDuration: 30_000, cacheMaxAge: 10 * 60_000 });
    jwksCache.set(provider.jwksUrl, set);
  }
  return set;
};

/** يفحص رمز الهوية ويرجع sub، والبريد إن وُثّق (للتسمية المختصرة وحدها، لا للمطابقة). */
export async function verifyIdentityToken(provider: ProviderConfig, idToken: string, nonce: string): Promise<{ sub: string; email?: string }> {
  const { payload } = await jwtVerify(idToken, keysFor(provider), {
    issuer: provider.issuers,
    audience: provider.clientId,
    algorithms: ['RS256'],
    clockTolerance: 60,
    maxTokenAge: '15m',
    requiredClaims: ['sub', 'iat', 'exp', 'nonce'],
  });
  if (typeof payload.nonce !== 'string' || !sameText(payload.nonce, nonce)) throw new IdentityFailure('nonce');
  if (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== provider.clientId) throw new IdentityFailure('azp');
  if (payload.azp !== undefined && payload.azp !== provider.clientId) throw new IdentityFailure('azp');
  if (typeof payload.sub !== 'string' || !SUBJECT.test(payload.sub)) throw new IdentityFailure('sub');
  const verified = payload.email_verified === true || payload.email_verified === 'true';
  return { sub: payload.sub, ...(typeof payload.email === 'string' && verified ? { email: payload.email } : {}) };
}

/** اسمٌ يميّز الحساب المربوط لصاحبه: بريد قوقل مختصرًا (حرفان والنطاق)، أو «حساب أبل». */
export function labelFor(provider: IdentityProvider, email?: string): string {
  if (provider === 'google' && email) {
    const at = email.lastIndexOf('@'); const local = email.slice(0, at); const domain = email.slice(at + 1);
    if (at > 0 && domain) return `${local.slice(0, 2)}•••@${domain}`.replace(/[\u0000-\u001f\u007f<>"'&]/g, '').slice(0, 80);
  }
  return provider === 'apple' ? 'حساب أبل' : 'حساب قوقل';
}

/* ── الحالة العابرة (في الذاكرة، لمرةٍ واحدة) ──────────────────────────────────── */
type Flow = { kind: 'signin' | 'link'; provider: IdentityProvider; nonce: string; bindHash: string; origin: string; uid?: string; native?: { challenge: string }; startedAtMs: number; expiresAt: number };
type Intent = { kind: 'signin' | 'link'; provider: IdentityProvider; uid?: string; expiresAt: number };
type Ticket = { kind: 'signin' | 'link'; provider: IdentityProvider; subHash: string; label: string; uid: string; challenge?: string; flowStartedAtMs: number; expiresAt: number };

class OnceMap<T extends { expiresAt: number }> {
  private map = new Map<string, T>();
  constructor(private now: () => number) {}
  put(key: string, value: T): boolean { this.sweep(); if (this.map.size >= MAX_TRANSIENT) return false; this.map.set(key, value); return true; }
  take(key: string): T | null { const value = this.map.get(key); if (!value) return null; this.map.delete(key); return value.expiresAt > this.now() ? value : null; }
  sweep() { const now = this.now(); for (const [key, value] of this.map) if (value.expiresAt <= now) this.map.delete(key); }
  get size() { return this.map.size; }
}

/* ── صفحات صغيرة (سكربتٌ من الموقع نفسه، بلا سكربتٍ مضمَّن) ───────────────────── */
/* السكربتان ثابتان حرفيًا: لا تُدرج فيهما قيمةٌ وقت التشغيل. مفتاحا التخزين مكتوبان نصًّا، واختبارٌ
 * يتحقق من مطابقتهما IDENTITY_BIND_STORAGE_KEY وIDENTITY_TICKET_STORAGE_KEY. والبيانات المتغيّرة تمرّ
 * في سمات data- مُهرَّبة تُقرأ بـ getAttribute. */
const PAGE_HEAD = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="referrer" content="no-referrer"><title>ميزان</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px system-ui,sans-serif;text-align:center;padding:24px}</style></head>';
const RETURN_PAGE = `${PAGE_HEAD}<body><p>جارٍ إكمال الدخول…</p><script src="/api/auth/identity/return.js"></script></body></html>`;
const DONE_PAGE = `${PAGE_HEAD}<body><p>انتهت هذه الخطوة. ارجع إلى تطبيق ميزان على جهازك، وأعد المحاولة منه إن لزم.</p></body></html>`;
const escapeAttr = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const startPage = (bind: string, url: string) => `${PAGE_HEAD}<body><p id="idp" data-bind="${escapeAttr(bind)}" data-url="${escapeAttr(url)}">جارٍ فتح صفحة الدخول…</p><script src="/api/auth/identity/start.js"></script></body></html>`;
const PAGE_CSP = "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const START_SCRIPT = `(function(){var e=document.getElementById("idp");var b=e&&e.getAttribute("data-bind")||"";var u=e&&e.getAttribute("data-url")||"";if(!/^[A-Za-z0-9_-]{43}$/.test(b)||!/^https:\\/\\/(accounts\\.google\\.com|appleid\\.apple\\.com)\\//.test(u)){location.replace("/?idp=failed");return}try{sessionStorage.setItem("mizan_idp_bind",b)}catch(x){}location.replace(u)})();`;
const RETURN_SCRIPT = `(function(){var h=location.hash.slice(1);history.replaceState(null,"",location.pathname);var p=new URLSearchParams(h);var m=/^\\/api\\/auth\\/identity\\/(google|apple)\\/return$/.exec(location.pathname);if(!m){location.replace("/?idp=failed");return}var b="";try{b=sessionStorage.getItem("mizan_idp_bind")||"";sessionStorage.removeItem("mizan_idp_bind")}catch(x){}var body={state:p.get("state")||"",id_token:p.get("id_token")||"",error:p.get("error")||"",bind:b};fetch("/api/auth/identity/"+m[1]+"/complete",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(body)}).then(function(r){return r.json()}).then(function(j){if(j&&j.ticket){try{sessionStorage.setItem("mizan_idp_ticket",JSON.stringify({ticket:j.ticket,kind:j.kind,provider:m[1]}))}catch(x){}}location.replace(j&&typeof j.redirect==="string"&&j.redirect.charAt(0)==="/"&&j.redirect.charAt(1)!=="/"?j.redirect:"/?idp=failed&provider="+m[1])}).catch(function(){location.replace("/?idp=failed&provider="+m[1])})})();`;

/* ── المسارات ──────────────────────────────────────────────────────────────────── */
/** القائمة الحرفية للمسارات. tests/identity-links.test.ts يقارنها بما سُجّل فعلًا. */
export const IDENTITY_ROUTES: ReadonlyArray<readonly [string, string]> = [
  ['GET', '/api/auth/identity/providers'],
  ['POST', '/api/auth/identity/signin/start'],
  ['POST', '/api/auth/identity/link/start'],
  ['GET', '/api/auth/identity/app/start'],
  ['GET', '/api/auth/identity/start.js'],
  ['GET', '/api/auth/identity/return.js'],
  ['GET', '/api/auth/identity/:provider/return'],
  ['POST', '/api/auth/identity/:provider/complete'],
  ['POST', '/api/auth/identity/redeem'],
  ['POST', '/api/auth/identity/link/confirm'],
  ['GET', '/api/auth/identity/links'],
  ['DELETE', '/api/auth/identity/links/:provider'],
  ['GET', IDENTITY_APP_DONE_PATH],
];

export type IdentityRuntime = { providers: ProviderSet; transientCounts(): { flows: number; intents: number; tickets: number } };

export function registerIdentityLinkRoutes(app: Express, deps: IdentityDeps): IdentityRuntime {
  const providers = deps.providers ?? providersFromEnv(deps.env);
  const now = deps.now ?? (() => Date.now());
  const isDemo = (req: Request) => Boolean(deps.isDemoRequest?.(req));
  const flows = new OnceMap<Flow>(now);
  const intents = new OnceMap<Intent>(now);
  const tickets = new OnceMap<Ticket>(now);

  const limits: IdentityRateLimits = { ...IDENTITY_RATE_LIMITS, ...(deps.limits || {}) };
  const limiter = (key: keyof IdentityRateLimits, options: { failuresOnly?: boolean } = {}): RequestHandler => rateLimit({
    windowMs: 60_000, limit: limits[key], standardHeaders: true, legacyHeaders: false,
    skipSuccessfulRequests: options.failuresOnly === true,
    message: { error: identityMessage('too-many'), code: 'too-many' },
  });

  const originOf = (req: Request) => identityOriginFor(requestHost(req), { production: deps.production, env: deps.env });
  /** POST/DELETE من الصفحة نفسها فقط (Sec-Fetch-Site وOrigin). */
  const sameOriginOnly: RequestHandler = (req, res, next) => {
    const site = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    const origin = String(req.headers.origin || '').trim().toLowerCase().replace(/\/$/, '');
    const allowedOrigin = (value: string) => { const match = /^(https?):\/\/([a-z0-9.-]+(?::\d{1,5})?)$/.exec(value); if (!match) return false; return identityOriginFor(match[2], { production: deps.production, env: deps.env }) === value; };
    const originOk = origin && origin !== 'null' ? allowedOrigin(origin) : false;
    if (origin && !originOk) return refuse(res, 403, 'failed');
    if (site && site !== 'same-origin' && site !== 'none' && !originOk) return refuse(res, 403, 'failed');
    next();
  };
  const enabled = (req: Request): Record<IdentityProvider, boolean> => {
    const on = !isDemo(req) && Boolean(originOf(req));
    return { apple: on && Boolean(providers.apple), google: on && Boolean(providers.google) };
  };
  function refuse(res: Response, status: number, outcome: IdentityOutcome, provider?: IdentityProvider | null) {
    res.status(status).json({ error: identityMessage(outcome, provider), code: outcome });
  }
  const audit = (entry: AuditEntry) => { try { deps.audit(entry); } catch { console.error('[identity] audit write failed'); } };
  const context = (req: Request, res: Response): { origin: string; provider: ProviderConfig } | null => {
    if (isDemo(req)) { refuse(res, 403, 'demo'); return null; }
    const requested = req.body?.provider;
    const provider = isIdentityProvider(requested) ? providers[requested] : undefined;
    const origin = originOf(req);
    if (!provider || !origin) { refuse(res, 400, 'unavailable', isIdentityProvider(requested) ? requested : null); return null; }
    return { origin, provider };
  };
  const nativeChallenge = (body: any): string | null => {
    if (body?.native === undefined) return '';
    const challenge = String(body?.native?.challenge || '');
    return TOKEN.test(challenge) ? challenge : null;
  };
  /** جلسة صاحب الحساب نفسه، وحسابه قابلٌ للربط، أو يردّ بالرفض. */
  const linkingOwner = async (req: Request, res: Response, provider?: IdentityProvider | null): Promise<{ session: SessionInfo; account: IdentityAccount } | null> => {
    let session: SessionInfo | null = null;
    try { session = await deps.sessionOf(req); } catch { session = null; }
    if (!session) { refuse(res, 401, 'session-ended', provider); return null; }
    let account: IdentityAccount | null = null;
    try { account = await deps.findAccount(session.uid); } catch { account = null; }
    if (!account) { refuse(res, 401, 'session-ended', provider); return null; }
    if (!account.active) { refuse(res, 403, 'inactive', provider); return null; }
    if (!account.linkable) { refuse(res, 403, 'excluded', provider); return null; }
    if (account.mfaEnrolled || session.secondFactor) { refuse(res, 403, 'mfa-protected', provider); return null; }
    return { session, account };
  };

  const startFlow = (provider: ProviderConfig, origin: string, fields: Pick<Flow, 'kind' | 'uid' | 'native'>): { url: string; bind: string } | null => {
    const state = newToken(); const nonce = newToken(); const bind = newToken(); const startedAtMs = now();
    const flow: Flow = { ...fields, provider: provider.id, nonce, bindHash: sha256hex(bind), origin, startedAtMs, expiresAt: startedAtMs + IDENTITY_FLOW_TTL_MS };
    if (!flows.put(sha256hex(state), flow)) return null;
    const url = new URL(provider.authorizeUrl);
    const params: Record<string, string> = {
      client_id: provider.clientId, redirect_uri: identityReturnUrl(origin, provider.id), response_type: provider.responseType,
      state, nonce, ...(provider.scope ? { scope: provider.scope } : {}), ...provider.extraParams,
    };
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    return { url: url.toString(), bind };
  };

  const webTarget = (outcome: IdentityOutcome, provider: string, kind?: 'signin' | 'link') => `/?${new URLSearchParams({ idp: outcome, ...(isIdentityProvider(provider) ? { provider } : {}), ...(kind === 'link' ? { kind } : {}) }).toString()}`;
  /* النتيجة في «#»: رمز الإكمال لا يصل خادمًا ولا سجلّ وصول. */
  const appTarget = (origin: string, result: string) => `${origin}${IDENTITY_APP_DONE_PATH}#${result}`;

  const complete = async (req: Request): Promise<{ redirect: string; ticket?: string; kind?: 'signin' | 'link' }> => {
    const providerId = String(req.params.provider || '');
    const provider = isIdentityProvider(providerId) ? providers[providerId] : undefined;
    const state = String(req.body?.state || '');
    const bind = String(req.body?.bind || '');
    if (isDemo(req) || !provider || !TOKEN.test(state)) return { redirect: webTarget('expired', providerId) };
    const flow = flows.take(sha256hex(state));
    if (!flow || flow.provider !== provider.id) return { redirect: webTarget('expired', providerId) };
    const finish = (outcome: IdentityOutcome) => flow.native ? { redirect: appTarget(flow.origin, `error=${outcome}`) } : { redirect: webTarget(outcome, provider.id, flow.kind) };
    if (!TOKEN.test(bind) || !sameText(sha256hex(bind), flow.bindHash)) { console.warn('[identity] return without the browser binding of its flow; refused.'); return finish('expired'); }
    if (req.body?.error) return finish('cancelled');
    const idToken = String(req.body?.id_token || '');
    if (idToken.length > 8192 || !ID_TOKEN.test(idToken)) return finish('failed');
    let sub: string; let email: string | undefined;
    try { ({ sub, email } = await verifyIdentityToken(provider, idToken, flow.nonce)); }
    catch (error) {
      const reason = error instanceof IdentityFailure ? error.message : String((error as any)?.code || 'verification failed');
      console.warn(`[identity] ${PROVIDER_NAME_EN[provider.id]} token refused: ${reason}`);
      audit({ uid: flow.uid || null, provider: provider.id, action: flow.kind === 'link' ? 'LINK_REFUSED' : 'SIGNIN_REFUSED', outcome: 'token-invalid' });
      return finish('failed');
    }
    const subHash = subjectHash(provider.id, sub);
    const label = labelFor(provider.id, email);
    const ticketCode = newToken();
    if (flow.kind === 'signin') {
      /* المطابقة بالمزوّد والمعرّف الثابت وحدهما. لا بريد. */
      const link = deps.store.getLink(linkId(provider.id, subHash));
      const account = link ? await deps.findAccount(link.uid).catch(() => null) : null;
      if (!link || !linkIsLive(deps.store, link, account)) {
        audit({ uid: null, provider: provider.id, action: 'SIGNIN_REFUSED', outcome: 'not-linked' });
        return finish('not-linked');
      }
      if (!account!.active) { audit({ uid: link.uid, provider: provider.id, action: 'SIGNIN_REFUSED', outcome: 'inactive' }); return finish('inactive'); }
      const ticket: Ticket = { kind: 'signin', provider: provider.id, subHash, label, uid: link.uid, ...(flow.native ? { challenge: flow.native.challenge } : {}), flowStartedAtMs: flow.startedAtMs, expiresAt: now() + IDENTITY_TICKET_TTL_MS };
      if (!tickets.put(sha256hex(ticketCode), ticket)) return finish('too-many');
      return flow.native ? { redirect: appTarget(flow.origin, `code=${ticketCode}`) } : { redirect: webTarget('continue', provider.id), ticket: ticketCode, kind: 'signin' };
    }
    if (!flow.uid) return finish('session-ended');
    const ticket: Ticket = { kind: 'link', provider: provider.id, subHash, label, uid: flow.uid, ...(flow.native ? { challenge: flow.native.challenge } : {}), flowStartedAtMs: flow.startedAtMs, expiresAt: now() + IDENTITY_TICKET_TTL_MS };
    if (!tickets.put(sha256hex(ticketCode), ticket)) return finish('too-many');
    return flow.native ? { redirect: appTarget(flow.origin, `code=${ticketCode}`) } : { redirect: webTarget('continue', provider.id, 'link'), ticket: ticketCode, kind: 'link' };
  };

  const takeTicket = (body: any, kind: Ticket['kind']): Ticket | null => {
    const code = String(body?.ticket || '');
    const verifier = body?.verifier === undefined ? '' : String(body.verifier);
    if (!TOKEN.test(code) || (verifier && !VERIFIER.test(verifier))) return null;
    const ticket = tickets.take(sha256hex(code));
    if (!ticket || ticket.kind !== kind) return null;
    if (ticket.challenge) { if (!verifier || !sameText(ticket.challenge, pkceChallenge(verifier))) return null; }
    else if (verifier) return null;
    return ticket;
  };

  /**
   * يربط الهوية بالحساب. الحسابات تُقرأ أولًا (await)، ثم كل الفحوص والكتابة في خطوةٍ متزامنة واحدة.
   * هويةٌ مربوطةٌ بحسابٍ قائم لا تُربط بآخر، وللحساب هويةٌ واحدة لكل مزوّد.
   */
  const commitLink = async (ticket: Ticket, account: IdentityAccount): Promise<IdentityOutcome> => {
    const id = linkId(ticket.provider, ticket.subHash);
    const seen = deps.store.getLink(id);
    const seenOwner = seen && seen.uid !== account.uid ? await deps.findAccount(seen.uid).catch(() => null) : account;
    /* ── من هنا: متزامن بلا await ── */
    const existing = deps.store.getLink(id);
    if (existing?.uid !== seen?.uid || existing?.linkedAtMs !== seen?.linkedAtMs) return 'too-many';
    if (ticket.flowStartedAtMs <= Number(deps.store.revokedAt(account.uid) || 0)) return 'session-ended';
    if (ticket.flowStartedAtMs <= Number(account.credentialsChangedAtMs || 0)) return 'session-ended';
    if (existing && linkIsLive(deps.store, existing, seenOwner)) return existing.uid === account.uid ? 'already-linked' : 'linked-elsewhere';
    const other = deps.store.linksFor(account.uid).find(row => row.provider === ticket.provider && row.id !== id && linkIsLive(deps.store, row, account));
    if (other) return 'provider-taken';
    for (const row of deps.store.linksFor(account.uid)) if (row.provider === ticket.provider && row.id !== id) deps.store.deleteLink(row.id);
    const linkedAtMs = Math.max(now(), Number(deps.store.revokedAt(account.uid) || 0) + 1, Number(account.credentialsChangedAtMs || 0) + 1);
    deps.store.putLink({ id, provider: ticket.provider, subHash: ticket.subHash, uid: account.uid, label: ticket.label, linkedAt: new Date(linkedAtMs).toISOString(), linkedAtMs });
    return 'linked';
  };

  /* ── التسجيل ── */
  app.get('/api/auth/identity/providers', limiter('providers'), (req: Request, res: Response) => { noStore(res); res.json(enabled(req)); });

  app.post('/api/auth/identity/signin/start', sameOriginOnly, limiter('signinStart'), (req: Request, res: Response) => {
    noStore(res);
    const ctx = context(req, res); if (!ctx) return;
    const challenge = nativeChallenge(req.body);
    if (challenge === null) return refuse(res, 400, 'expired');
    if (challenge) {
      if (!intents.put(challenge, { kind: 'signin', provider: ctx.provider.id, expiresAt: now() + IDENTITY_TICKET_TTL_MS })) return refuse(res, 429, 'too-many');
      return res.json({ native: true });
    }
    const started = startFlow(ctx.provider, ctx.origin, { kind: 'signin' });
    if (!started) return refuse(res, 429, 'too-many');
    res.json(started);
  });

  app.post('/api/auth/identity/link/start', sameOriginOnly, limiter('linkStart'), async (req: Request, res: Response, next: NextFunction) => {
    try {
      noStore(res);
      const ctx = context(req, res); if (!ctx) return;
      const owner = await linkingOwner(req, res, ctx.provider.id); if (!owner) return;
      /* جلسةٌ مسروقة لا تزرع بابًا دائمًا: من لم يدخل للتوّ يعيد كلمة مروره أولًا. */
      if (now() - Number(owner.session.authTimeMs || 0) >= IDENTITY_FRESH_LOGIN_MS) return refuse(res, 403, 'reauth-required', ctx.provider.id);
      const challenge = nativeChallenge(req.body);
      if (challenge === null) return refuse(res, 400, 'expired');
      if (challenge) {
        if (!intents.put(challenge, { kind: 'link', provider: ctx.provider.id, uid: owner.account.uid, expiresAt: now() + IDENTITY_TICKET_TTL_MS })) return refuse(res, 429, 'too-many');
        return res.json({ native: true });
      }
      const started = startFlow(ctx.provider, ctx.origin, { kind: 'link', uid: owner.account.uid });
      if (!started) return refuse(res, 429, 'too-many');
      res.json(started);
    } catch (error) { next(error); }
  });

  app.get('/api/auth/identity/app/start', limiter('appStart'), (req: Request, res: Response) => {
    noStore(res);
    const origin = originOf(req);
    const challenge = String(req.query.challenge || '');
    const bounce = (outcome: IdentityOutcome) => res.redirect(302, appTarget(origin || IDENTITY_OFFICIAL_ORIGINS[0], `error=${outcome}`));
    if (isDemo(req) || !origin) return bounce('unavailable');
    if (!TOKEN.test(challenge)) return bounce('expired');
    const intent = intents.take(challenge);
    if (!intent) return bounce('expired');
    const provider = providers[intent.provider];
    if (!provider) return bounce('unavailable');
    const started = startFlow(provider, origin, { kind: intent.kind, uid: intent.uid, native: { challenge } });
    if (!started) return bounce('too-many');
    res.setHeader('Content-Security-Policy', PAGE_CSP);
    res.type('html').send(startPage(started.bind, started.url));
  });

  app.get('/api/auth/identity/start.js', (_req: Request, res: Response) => { res.setHeader('Cache-Control', 'no-cache'); res.type('application/javascript').send(START_SCRIPT); });
  app.get('/api/auth/identity/return.js', (_req: Request, res: Response) => { res.setHeader('Cache-Control', 'no-cache'); res.type('application/javascript').send(RETURN_SCRIPT); });

  app.get('/api/auth/identity/:provider/return', limiter('returnPage'), (req: Request, res: Response) => {
    noStore(res);
    if (!isIdentityProvider(String(req.params.provider || ''))) return res.status(404).end();
    res.setHeader('Content-Security-Policy', PAGE_CSP);
    res.type('html').send(RETURN_PAGE);
  });

  app.post('/api/auth/identity/:provider/complete', sameOriginOnly, limiter('complete'), async (req: Request, res: Response, next: NextFunction) => {
    noStore(res);
    if (!isIdentityProvider(String(req.params.provider || ''))) return res.status(404).end();
    try { res.json(await complete(req)); } catch (error) { next(error); }
  });

  app.post('/api/auth/identity/redeem', sameOriginOnly, limiter('redeemFailures', { failuresOnly: true }), async (req: Request, res: Response) => {
    noStore(res);
    if (isDemo(req)) return refuse(res, 403, 'demo');
    const ticket = takeTicket(req.body, 'signin');
    if (!ticket) return refuse(res, 400, 'expired');
    /* الربط ما زال قائمًا وللحساب نفسه منذ صدرت التذكرة. */
    const id = linkId(ticket.provider, ticket.subHash);
    const account = await deps.findAccount(ticket.uid).catch(() => null);
    const link = deps.store.getLink(id);
    if (!link || link.uid !== ticket.uid || !linkIsLive(deps.store, link, account)) return refuse(res, 401, 'not-linked', ticket.provider);
    if (!account!.active) { audit({ uid: ticket.uid, provider: ticket.provider, action: 'SIGNIN_REFUSED', outcome: 'inactive' }); return refuse(res, 403, 'inactive', ticket.provider); }
    let customToken = '';
    try { customToken = await deps.mintSignInToken(ticket.uid); }
    catch { console.error('[identity] could not mint a Firebase sign-in token'); audit({ uid: ticket.uid, provider: ticket.provider, action: 'SIGNIN_REFUSED', outcome: 'token-mint-failed' }); return refuse(res, 503, 'unavailable', ticket.provider); }
    const fresh = deps.store.getLink(id);
    if (fresh && fresh.uid === ticket.uid) deps.store.putLink({ ...fresh, lastUsedAt: new Date(now()).toISOString() });
    audit({ uid: ticket.uid, provider: ticket.provider, action: 'SIGNIN', outcome: 'signed-in' });
    res.json({ outcome: 'signed-in', provider: ticket.provider, customToken });
  });

  app.post('/api/auth/identity/link/confirm', sameOriginOnly, limiter('linkConfirm'), async (req: Request, res: Response, next: NextFunction) => {
    try {
      noStore(res);
      if (isDemo(req)) return refuse(res, 403, 'demo');
      const ticket = takeTicket(req.body, 'link');
      if (!ticket) return refuse(res, 400, 'expired');
      const owner = await linkingOwner(req, res, ticket.provider); if (!owner) return;
      /* الجلسة لصاحب الحساب الذي بدأ الربط، لا لغيره. */
      if (owner.account.uid !== ticket.uid) return refuse(res, 401, 'session-ended', ticket.provider);
      const outcome = await commitLink(ticket, owner.account);
      if (outcome === 'linked' || outcome === 'linked-elsewhere' || outcome === 'provider-taken') audit({ uid: ticket.uid, provider: ticket.provider, action: outcome === 'linked' ? 'LINKED' : 'LINK_REFUSED', outcome });
      const ok = outcome === 'linked' || outcome === 'already-linked';
      res.status(ok ? 200 : outcome === 'session-ended' ? 401 : 409).json({ outcome, code: outcome, provider: ticket.provider, message: identityMessage(outcome, ticket.provider), ...(ok ? {} : { error: identityMessage(outcome, ticket.provider) }) });
    } catch (error) { next(error); }
  });

  app.get('/api/auth/identity/links', limiter('links'), async (req: Request, res: Response, next: NextFunction) => {
    try {
      noStore(res);
      const providerSwitches = enabled(req);
      if (isDemo(req)) return res.json({ available: false, reason: 'demo', providers: providerSwitches, links: [] });
      let session: SessionInfo | null = null;
      try { session = await deps.sessionOf(req); } catch { session = null; }
      if (!session) return refuse(res, 401, 'session-ended');
      const account = await deps.findAccount(session.uid).catch(() => null);
      if (!account || !account.active) return res.json({ available: false, reason: 'inactive', providers: providerSwitches, links: [] });
      if (!account.linkable) return res.json({ available: false, reason: 'excluded', providers: providerSwitches, links: [] });
      if (account.mfaEnrolled || session.secondFactor) return res.json({ available: false, reason: 'mfa-protected', providers: providerSwitches, links: [] });
      const links = deps.store.linksFor(account.uid)
        .filter(row => linkIsLive(deps.store, row, account))
        .sort((a, b) => IDENTITY_PROVIDERS.indexOf(a.provider) - IDENTITY_PROVIDERS.indexOf(b.provider))
        .map(row => ({ provider: row.provider, label: row.label, linkedAt: row.linkedAt, lastUsedAt: row.lastUsedAt || null }));
      res.json({ available: Boolean(originOf(req)), providers: providerSwitches, links });
    } catch (error) { next(error); }
  });

  app.delete('/api/auth/identity/links/:provider', sameOriginOnly, limiter('unlink'), async (req: Request, res: Response, next: NextFunction) => {
    try {
      noStore(res);
      const provider = String(req.params.provider || '');
      if (!isIdentityProvider(provider)) return res.status(404).json({ error: 'مزوّدٌ غير معروف.' });
      if (isDemo(req)) return refuse(res, 403, 'demo');
      let session: SessionInfo | null = null;
      try { session = await deps.sessionOf(req); } catch { session = null; }
      if (!session) return refuse(res, 401, 'session-ended', provider);
      /* إلغاء الربط مسموحٌ دائمًا لصاحب الحساب، ولو صار حسابه غير قابلٍ للربط: الإغلاق لا يحتاج إذنًا. */
      const rows = deps.store.linksFor(session.uid).filter(row => row.provider === provider);
      for (const row of rows) deps.store.deleteLink(row.id);
      if (!rows.length) return res.status(404).json({ error: identityMessage('failed', provider), code: 'not-linked' });
      audit({ uid: session.uid, provider, action: 'UNLINKED', outcome: 'unlinked' });
      res.json({ outcome: 'unlinked', provider, message: identityMessage('unlinked', provider) });
    } catch (error) { next(error); }
  });

  app.get(IDENTITY_APP_DONE_PATH, (_req: Request, res: Response) => {
    noStore(res);
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    res.type('html').send(DONE_PAGE);
  });

  return { providers, transientCounts: () => ({ flows: flows.size, intents: intents.size, tickets: tickets.size }) };
}

/**
 * يُسقط كل ربطٍ لحساب (تغيير كلمة المرور أو إعادة تعيينها، حذف الحساب).
 * علامة الإسقاط تُكتب أولًا وتُفحص عند كل دخول، ثم تُحذف السجلات. يرجع عدد ما حُذف.
 */
export function revokeIdentityLinks(store: IdentityStore, uid: string, atMs: number = Date.now()): number {
  if (!uid) return 0;
  store.markRevoked(uid, Math.max(atMs, Number(store.revokedAt(uid) || 0) + 1));
  let removed = 0;
  for (const row of store.linksFor(uid)) if (store.deleteLink(row.id)) removed += 1;
  return removed;
}

/* ── مخزن ملفيّ بجوار سجل الهويات (الوحدة الدائمة نفسها) ───────────────────────── */
type StoreFile = { version: 1; links: Record<string, IdentityLinkRecord>; revoked: Record<string, number> };

/** ملفٌ واحد `identity-links.json` بصلاحية 0600، يُكتب ذرّيًا (ملف مؤقت ثم إعادة تسمية). */
export class FileIdentityStore implements IdentityStore {
  private file: string;
  private state: StoreFile;
  constructor(dir: string) {
    if (!dir) throw new Error('IDENTITY_LINKS_DIR_REQUIRED');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = path.join(dir, 'identity-links.json');
    this.state = fs.existsSync(this.file) ? FileIdentityStore.parse(fs.readFileSync(this.file, 'utf8')) : { version: 1, links: {}, revoked: {} };
  }
  private static parse(raw: string): StoreFile {
    const parsed = JSON.parse(raw) as StoreFile;
    if (!parsed || parsed.version !== 1 || typeof parsed.links !== 'object' || typeof parsed.revoked !== 'object') throw new Error('IDENTITY_LINKS_CORRUPT');
    return parsed;
  }
  private flush() {
    const tmp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
  getLink(id: string) { const row = this.state.links[id]; return row ? { ...row } : undefined; }
  linksFor(uid: string) { return Object.values(this.state.links).filter(row => row.uid === uid).map(row => ({ ...row })); }
  putLink(record: IdentityLinkRecord) { this.state.links[record.id] = { ...record }; this.flush(); }
  deleteLink(id: string) { if (!this.state.links[id]) return false; delete this.state.links[id]; this.flush(); return true; }
  revokedAt(uid: string) { return Number(this.state.revoked[uid] || 0); }
  markRevoked(uid: string, atMs: number) { this.state.revoked[uid] = atMs; this.flush(); }
}
