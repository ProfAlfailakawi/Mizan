# «حسابٌ واحد» — الدخول بحساب أبل أو قوقل المربوط

> منقول من schedule-kw (#712، #716–#722) ومن مِراس (#400)، ومكيَّف لمصادقة ميزان: Firebase Authentication مع سجل الهويات على الخادم.
> الخادم: `server/identity-links.ts` · المشترك: `shared/linked-sign-in.ts` · الواجهة: `src/components/auth/LinkedSignIn.tsx` و`src/lib/linked-sign-in-client.ts` · iPhone: `apple/ios/App/App/IdentitySheet.swift` و`Screens/Logic/IdentitySheetLogic.swift`.

## النموذج

1. الحسابات لا تُنشأ من هنا أبدًا: دعوةٌ يعتمدها مدير الجهة ثم تفعيلٌ ببريد الدعوة وكلمة مرور، كما هو اليوم.
2. صاحب الحساب، بعد دخوله، يفتح «حسابي» ← «الدخول بحساب أبل أو قوقل» ← «ربط».
3. بعدها يدخل من شاشة الدخول بزرّ «الدخول بحساب أبل» أو «الدخول بحساب قوقل».
4. هويةٌ غير مربوطة تُرفض («غير مربوط») ولا تُنشئ حسابًا، لا في ميزان ولا في Firebase.
5. المطابقة بـ`sha256(provider|sub)` وحده. **البريد لا يُستعمل لأي قرار**: بريد أبل أو قوقل المطابق لبريد مديرٍ أو مالكٍ لا يفتح شيئًا، ولا يُكتب في Firebase، ولا يصل إلى رمز الجلسة.
6. الربط لا يمسّ التخويلات: الدور يُقرأ من سجل الهويات في كل طلب كما كان، فلا يتغيّر شيءٌ من التحكيم أو الدرجات أو القرعة أو الاعتراضات.

## لماذا لا نستعمل ربط Firebase نفسه

`signInWithPopup` بهويةٍ غير مربوطة **يُنشئ** مستخدمًا في Firebase، وإعداد «حساب واحد لكل بريد» يطابق بالبريد (قوقل مزوّدٌ موثوق يستولي على حساب كلمة مرورٍ ببريدٍ غير موثَّق). كلاهما ممنوع هنا. لذلك:

- يفحص الخادم رمز الهوية (ID token) بنفسه بمكتبة `jose` على مفاتيح المزوّد المنشورة: RS256 فقط، المُصدِر، الجمهور، `azp`، عمر أقصى 15 دقيقة، و`nonce` بمقارنة ثابتة الزمن.
- إن كانت الهوية مربوطة أصدر **رمز دخولٍ مخصّصًا (custom token) لمستخدم Firebase القائم نفسه** بلا مطالبات إضافية، فتُكمل الصفحة بـ`signInWithCustomToken` ثم يمرّ كل طلبٍ بالحرّاس المعتادة: سجل الهويات، والتحقق بخطوتين، وتعليق الجهة.

## من يُربط ومن لا يُربط (رفضٌ افتراضي)

- لا يُربط إلا حسابٌ **كل** أدواره عامة: `participant` أو `guardian` (`LINKABLE_ROLES` في `shared/linked-sign-in.ts`).
  أي دورٍ آخر في `ALL_GOVERNANCE_ROLES` — إدارة، تحكيم، تدقيق، تشغيل (`ops_manager`، `exception_host`، `delegation_manager`)، بثّ (`broadcast_operator`)، دعم (`support_agent`) — أو دورٌ يُضاف لاحقًا: لا ربط.
- مطالبات Firebase تُقرأ أيضًا عند كل ربطٍ ودخول، لأن مزامنتها قد تتأخّر عن السجل: `role`/`roles` غير عام، أو علم `admin`/`super_admin`/`staff`/`isAdmin` ⇒ رفض.
- كل مسارٍ ينتهي بدورٍ غير عام فعّال على حساب — تفعيل دعوة أو إعادة إصدارها، `updateGrant`، `resumeGrant`، `resumeAccount` — يُسقط روابطه فورًا (`onPrivilegedGrant`)، فلا يعود ربطٌ نائم إن خُفض الدور لاحقًا.
- كل حسابٍ يحمل دورًا يشترط له النشر التحقق بخطوتين (`MIZAN_REQUIRE_MFA_FOR_SUPER_ADMIN` / `MIZAN_REQUIRE_MFA_FOR_SENSITIVE`).
- كل حسابٍ سجّل عاملًا ثانيًا في Firebase: الرمز المخصّص لا يحمل عاملًا ثانيًا، فلا يُفتح به ما يحميه ذلك العامل.
- الحسابات غير الفعّالة أو المعطَّلة في Firebase، والبيئة التجريبية.

هؤلاء لا يرون قسم الربط في «حسابي» أصلًا: لا صفّ ولا زرّ «ربط» معطّل ولا رسالة. والخادم يردّ قائمة روابطهم فارغة، فيُمحى علم الجهاز وتختفي أزرار شاشة الدخول.

## التدفّق في المتصفح

1. `POST /api/auth/identity/{signin|link}/start` ← رابط المزوّد و`bind` (سرٌّ لهذا التبويب في sessionStorage؛ Firebase Hosting يحذف كل كعكة عدا `__session`). الربط يشترط رمز Firebase بدخولٍ خلال عشر دقائق (`auth_time`)، وإلا تطلب الواجهة كلمة المرور (`reauthenticateWithCredential`).
2. قوقل: `response_type=id_token`، `response_mode=fragment`. أبل: `response_type=code id_token`، `response_mode=fragment`، بلا نطاقات (الـcode لا يُبدَّل أبدًا).
3. صفحة العودة `GET /api/auth/identity/{provider}/return` تقرأ «#» وتمحوه وترسل الرمز إلى `POST …/complete` مع `bind`. CSP صارمة، سكربت من الأصل نفسه، `no-store`.
4. الخادم يعيد تذكرة لمرة واحدة (دقيقتان) وتوجيهًا إلى `/?idp=continue`؛ الصفحة تصرفها بـ`/redeem` (يعيد الرمز المخصّص) أو `/link/confirm` (برمز Firebase لصاحب الحساب نفسه).

## التدفّق في تطبيق iPhone (iOS 17.4+)

الصفحة تولّد verifier وتسجّل challenge = SHA-256 لدى الخادم، ثم تطلب من التطبيق فتح ورقة `ASWebAuthenticationSession` على `/api/auth/identity/app/start?challenge=…`. الورقة تنتهي على `https://mizan-quran.web.app/app-handoff/done#code=…`، رابط https لنطاقنا لا يلتقطه إلا تطبيقنا (`webcredentials:mizan-quran.web.app` في الاستحقاقات وفي `apple-app-site-association`). الكود لا يُصرف إلا مع الـverifier الذي بقي في الصفحة.

- iOS أقدم من 17.4، ونسخ التطبيق قبل البناء 9، وAndroid، وتطبيق Mac: لا أزرار. الحسابات المربوطة تعمل من المتصفح.

## متى تظهر الأزرار في شاشة الدخول (قرار المالك)

لا يظهر زرّ «الدخول بحساب أبل» أو «الدخول بحساب قوقل» إلا إن اجتمع أمران: أن يكون المزوّد مضبوطًا في الخادم،
وأن يكون هذا الجهاز قد عرف ربطه. يُحفظ ذلك في علمٍ محلّي (`localStorage['mizan.linkedProviders']`) هو مصفوفة
أسماء مزوّدين فقط (`"apple"` / `"google"`)، بلا معرّف ولا بريد ولا `sub` ولا رمز.

- يُضاف المزوّد بعد ربطٍ ناجح، وبعد دخولٍ ناجح به.
- يطابق العلم قائمة روابط الحساب كلما حُمّلت في «حسابي»، ويُمحى المفتاح إن عادت فارغة.
- يُحذف المزوّد بعد إلغاء ربطه، وبعد ردّ «غير مربوط» من الخادم.
- ورقة iPhone الأصلية لا تُفتح إلا من هذه الأزرار، فتتبع العلم نفسه.
- قسم الربط في «حسابي» يبقى ظاهرًا للمسجَّل دائمًا. قواعد الخادم لم تتغيّر: العلم إخفاءٌ في الواجهة، لا صلاحية.

## خصائص الأمان

| الخاصية | أين |
|---|---|
| قائمة مسارات حرفية (13) يقارنها اختبار بما سُجّل | `IDENTITY_ROUTES` |
| `state` لمرة واحدة ومربوط بالتبويب (`bind`)، و`nonce` في الرمز | `complete()` |
| الربط يشترط دخولًا خلال عشر دقائق، والتأكيد بجلسة صاحب الحساب نفسه | `link/start`، `link/confirm` |
| هوية واحدة لحساب واحد، وحساب أبل/قوقل واحد لكل حساب؛ الفحص والكتابة متزامنان | `commitLink()` |
| إعادة تعيين كلمة المرور (عند إصدار الرابط وعند استعماله) وحذف الحساب تُسقط الروابط؛ وكل ربطٍ أقدم من `tokensValidAfterTime` لمستخدم Firebase ساقط (يتقدّم مع كل تغيير لكلمة المرور أو إبطال للجلسات) | `dropIdentityLinks` في `server.ts`، `linkIsLive()` |
| الرمز المخصّص بلا مطالبات إضافية؛ الدور من سجل الهويات وحده | `mintFirebaseSignInToken` |
| طلبات POST/DELETE من الصفحة نفسها فقط | `sameOriginOnly` |
| لا رمز ولا `sub` ولا تذكرة ولا بريد في السجلات أو سجل التدقيق | اختبار التسرّب |
| المخزَّن (`identity-links.json` بجوار سجل الهويات، 0600): `sha256(provider|sub)` وتسمية مقنّعة للعرض فقط | `FileIdentityStore` |

الحالة العابرة (التدفّقات والتذاكر) في ذاكرة العملية. هذا صحيح لأن خدمة `mizan` تعمل بنسخة واحدة (`--max-instances 1` في `cloudbuild.yaml`)؛ إن زاد العدد يجب نقلها إلى مخزن مشترك.

## الإعداد (يقوم به المالك؛ لا شيء منه في هذا المستودع)

متغيّرات البيئة على خدمة Cloud Run `mizan` (المنطقة `me-central1`، المشروع `mizan-f2ce3`):

| المتغيّر | القيمة |
|---|---|
| `IDENTITY_GOOGLE_CLIENT_ID` | معرّف عميل قوقل من نوع «Web application» |
| `IDENTITY_APPLE_SERVICES_ID` | Services ID لـSign in with Apple |
| `IDENTITY_EXTRA_ORIGINS` | اختياري: أصول https إضافية مفصولة بفواصل |

وحساب تشغيل الخدمة يحتاج صلاحية `iam.serviceAccounts.signBlob` على نفسه (الدور `roles/iam.serviceAccountTokenCreator` على حسابه هو) لإصدار الرمز المخصّص، وصلاحية قراءة مستخدمي Firebase Auth (يملكها إن كان يكتب المطالبات اليوم). بلا signBlob يفشل الدخول برسالة «غير متاح» ولا يتأثّر شيءٌ آخر.

ما يُسجَّل لدى المزوّدَين:

- قوقل — Authorized JavaScript origins: `https://mizan-quran.web.app` · Authorized redirect URIs: `https://mizan-quran.web.app/api/auth/identity/google/return`
- أبل — Services ID مربوط بالمعرّف الأساسي `com.dralfailakawi.mizan` (الفريق `55V8UB9X3H`) · Domains: `mizan-quran.web.app` · Return URLs: `https://mizan-quran.web.app/api/auth/identity/apple/return`

لا يلزم تعديل `firebase.json`: إعادة التوجيه `**` إلى Cloud Run تغطي `/api/**` و`/app-handoff/done`.

## الاختبارات

- `tests/identity-links.test.ts` — المسارات على Express حقيقي بمفاتيح RSA محلية، وسجل هويات حقيقي في مجلد مؤقت.
- `apple/NativeTests/Tests/NativeCoreTests/IdentitySheetTests.swift` — منطق ورقة iPhone (`swift test`).
