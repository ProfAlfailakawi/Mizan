/**
 * «حسابٌ واحد» — الدخول بحساب أبل أو قوقل المربوط بحساب ميزان.
 *
 * أسماء المزوّدَين ونتائج الربط والدخول ورسائلها، يقرؤها الخادم (server/identity-links.ts)
 * والواجهة (src/components/auth/LinkedSignIn.tsx) معًا، فلا تختلف رسالةٌ عن سببها.
 *
 * القاعدة: حساب ميزان يُنشأ كما هو اليوم (دعوةٌ يعتمدها مدير الجهة ثم تفعيلٌ بكلمة مرور).
 * حساب أبل أو قوقل لا يُنشئ حسابًا أبدًا ولا يمنح دورًا: يُربط بحسابٍ قائم بيد صاحبه وهو داخل،
 * ثم يصير بابًا آخر إلى الحساب نفسه، والأدوار تُقرأ من سجل الهويات لا من أبل أو قوقل.
 */
export type IdentityProvider = 'google' | 'apple';
export const IDENTITY_PROVIDERS: IdentityProvider[] = ['apple', 'google'];
export const PROVIDER_NAME: Record<IdentityProvider, string> = { apple: 'أبل', google: 'قوقل' };
export const PROVIDER_NAME_EN: Record<IdentityProvider, string> = { apple: 'Apple', google: 'Google' };
export const isIdentityProvider = (value: unknown): value is IdentityProvider => value === 'google' || value === 'apple';

/**
 * الربط مرفوضٌ افتراضيًا. لا يُربط بأبل أو قوقل إلا حسابٌ كل أدواره من هذه القائمة: الأدوار العامة
 * البسيطة وحدها (المتسابق ووليّ الأمر). أي دورٍ آخر — إدارة، تحكيم، تدقيق، تشغيل، بثّ، دعم، أو دورٌ يُضاف
 * لاحقًا — يُسقط الربط ويُخفي واجهته. حساب بلا دورٍ معروف لا يُربط أيضًا.
 */
export const LINKABLE_ROLES: readonly string[] = ['participant', 'guardian'];
export const rolesMayLink = (roles: readonly unknown[]) =>
  roles.length > 0 && roles.every(role => typeof role === 'string' && LINKABLE_ROLES.includes(role));

export const IDENTITY_OUTCOMES = [
  'continue',
  'signed-in',
  'linked',
  'unlinked',
  'already-linked',
  'not-linked',
  'linked-elsewhere',
  'provider-taken',
  'inactive',
  'reauth-required',
  'session-ended',
  'cancelled',
  'expired',
  'failed',
  'unavailable',
  'demo',
  'excluded',
  'mfa-protected',
  'too-many',
] as const;
export type IdentityOutcome = typeof IDENTITY_OUTCOMES[number];
export const isIdentityOutcome = (value: unknown): value is IdentityOutcome =>
  (IDENTITY_OUTCOMES as readonly string[]).includes(String(value));

/** نتائج تُقرأ نجاحًا، وما عداها تنبيه. */
export const IDENTITY_SUCCESS: IdentityOutcome[] = ['signed-in', 'linked', 'unlinked', 'already-linked'];

/** الرسالة العربية. لا تقول إن كان حسابٌ آخر موجودًا ولا لمن هو. */
export function identityMessage(outcome: IdentityOutcome, provider?: IdentityProvider | null): string {
  const name = provider ? PROVIDER_NAME[provider] : 'أبل أو قوقل';
  switch (outcome) {
    case 'continue': return 'جارٍ إكمال الدخول…';
    case 'signed-in': return `دخلتَ بحساب ${name}.`;
    case 'linked': return `رُبط حساب ${name} بحسابك، وصار بإمكانك الدخول به من شاشة الدخول.`;
    case 'unlinked': return `أُلغي ربط حساب ${name}، ولن يُدخَل به إلى حسابك بعد الآن.`;
    case 'already-linked': return `حساب ${name} هذا مربوطٌ بحسابك من قبل.`;
    case 'not-linked': return `حساب ${name} هذا غير مربوط بأي حساب في ميزان. ادخل ببريدك وكلمة المرور، ثم اربطه من «حسابي».`;
    case 'linked-elsewhere': return `حساب ${name} هذا مربوطٌ بحسابٍ آخر في ميزان، فلا يُربط بحسابين. ألغِ ربطه من ذلك الحساب أولًا.`;
    case 'provider-taken': return `في حسابك حسابُ ${name} آخرُ مربوطٌ من قبل. ألغِ ربطه أولًا لتربط غيره.`;
    case 'inactive': return 'هذا الحساب غير مفعّل أو موقوف. راجع مدير جهتك.';
    case 'reauth-required': return `أكّد كلمة المرور لتربط حساب ${name}.`;
    case 'session-ended': return 'انتهت جلستك قبل إتمام الربط. ادخل من جديد ثم أعد الربط.';
    case 'cancelled': return `أُلغي الدخول إلى ${name} قبل إتمامه، ولم يتغيّر شيء.`;
    case 'expired': return 'انتهت مهلة الطلب. أعد المحاولة.';
    case 'unavailable': return `الدخول بحساب ${name} غير متاح هنا الآن.`;
    case 'demo': return 'ربط حساب أبل أو قوقل غير متاح في البيئة التجريبية.';
    case 'excluded': return 'حسابات إدارة المنصة والحسابات التي تشترط التحقق بخطوتين تدخل بكلمة المرور فقط، ولا تُربط بحساب أبل أو قوقل.';
    case 'mfa-protected': return 'هذا الحساب محميٌّ بالتحقق بخطوتين، فيدخل بكلمة المرور ورمز التطبيق فقط، ولا يُربط بحساب أبل أو قوقل.';
    case 'too-many': return 'محاولات كثيرة جدًّا. حاول بعد دقيقة.';
    case 'failed':
    default: return `تعذّر التحقق من حسابك لدى ${name}. أعد المحاولة، أو ادخل بكلمة المرور.`;
  }
}

/** الرسالة الإنجليزية لواجهة ‎LTR‎ وحدها. */
export function identityMessageEn(outcome: IdentityOutcome, provider?: IdentityProvider | null): string {
  const name = provider ? PROVIDER_NAME_EN[provider] : 'Apple or Google';
  switch (outcome) {
    case 'continue': return 'Finishing sign-in…';
    case 'signed-in': return `Signed in with ${name}.`;
    case 'linked': return `Your ${name} account is linked. You can now sign in with it.`;
    case 'unlinked': return `Your ${name} account was unlinked.`;
    case 'already-linked': return `This ${name} account is already linked to you.`;
    case 'not-linked': return `This ${name} account is not linked to any Mizan account. Sign in with your email and password, then link it from My account.`;
    case 'linked-elsewhere': return `This ${name} account is linked to another Mizan account.`;
    case 'provider-taken': return `Another ${name} account is already linked. Unlink it first.`;
    case 'inactive': return 'This account is not active. Contact your organization administrator.';
    case 'reauth-required': return `Confirm your password to link ${name}.`;
    case 'session-ended': return 'Your session ended before linking finished. Sign in again and retry.';
    case 'cancelled': return `${name} sign-in was cancelled. Nothing changed.`;
    case 'expired': return 'The request expired. Try again.';
    case 'unavailable': return `${name} sign-in is not available here.`;
    case 'demo': return 'Linking is not available in the demo.';
    case 'excluded': return 'Platform administrators and accounts that require two-step verification sign in with a password only.';
    case 'mfa-protected': return 'This account uses two-step verification, so it signs in with a password and code only.';
    case 'too-many': return 'Too many attempts. Try again in a minute.';
    case 'failed':
    default: return `${name} could not verify your account. Try again or use your password.`;
  }
}

/** رمز الإكمال وتحدّي PKCE: 43 حرفًا base64url. */
export const IDENTITY_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const IDENTITY_VERIFIER_PATTERN = /^[A-Za-z0-9._~-]{43,128}$/;

/**
 * علمٌ محلّيّ في هذا الجهاز (localStorage): أسماء المزوّدين المربوطين فقط («apple»/«google»)،
 * لا معرّف ولا بريد ولا رمز. شاشة الدخول لا تُظهر زرّ مزوّدٍ إلا إن كان مفعّلًا في الخادم وفي هذا العلم.
 */
export const LINKED_PROVIDERS_STORAGE_KEY = 'mizan.linkedProviders';

/** مفاتيح sessionStorage التي تنقل الربط بين الصفحة وصفحة الرجوع في التبويب نفسه. */
export const IDENTITY_BIND_STORAGE_KEY = 'mizan_idp_bind';
export const IDENTITY_TICKET_STORAGE_KEY = 'mizan_idp_ticket';

/** المسار الذي تنتهي عليه ورقة التطبيق (ASWebAuthenticationSession ‎.https‎، iOS 17.4+). */
export const IDENTITY_APP_DONE_PATH = '/app-handoff/done';
