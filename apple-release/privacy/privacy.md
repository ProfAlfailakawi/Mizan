# الخصوصية — ميزان

- **التتبع (ATT):** لا. لا SDK إعلانات أو تتبع في الغلاف الأصلي.
- **Privacy Manifest:** `apple/ios/App/App/PrivacyInfo.xcprivacy` — UserDefaults (CA92.1) لحفظ آخر صفحة. Capacitor يضمّن ملفاته الخاصة عبر SPM.
- **أذونات الجهاز:** microphone.
- **بيانات يجمعها الموقع المستضاف (تُعلن في App Store Connect):** OWNER-TODO — راجع سياسة الموقع؛ عادةً: البريد/الاسم (حساب)، المحتوى الذي يرفعه المستخدم، بيانات التشخيص إن وُجدت. لا تُعلن ما لم يُتحقق منه.
- **الحساب والحذف:** حسابات محكّمين/جهات؛ يلزم مسار حذف.
- **التشفير:** HTTPS فقط → `ITSAppUsesNonExemptEncryption = false`.
- **بطاقة شاشة القفل (Live Activity):** يحفظ الخادم توكنات ActivityKit ومعرّفاً عشوائياً لتثبيت التطبيق (ليس IDFA/IDFV) مربوطةً بحساب صاحبها، لتحديث بطاقته فقط، وتُحذف بانتهائها أو بحذف الحساب (توكن البدء عن بُعد: حتى الإيقاف أو 60 يوماً). OWNER-TODO: راجع إجابة App Store Connect عن «Identifiers → Device ID» (الغرض: App Functionality، دون تتبّع).
