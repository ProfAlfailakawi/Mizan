/* «المظهر» قبل أول رسم: يقرأ التفضيل المحفوظ (src/lib/mihrab-theme.ts) فإن غاب تبع مظهر الجهاز.
   ملف خارجي متزامن في <head> لأن سياسة المحتوى تمنع السكربتات المضمّنة. */
(function () {
  try {
    var v = null;
    try { v = localStorage.getItem('mizan.theme'); } catch (e) { /* تخزين غير متاح */ }
    var dark = v === 'mihrab' || (v !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.setAttribute('data-mizan-theme', 'mihrab');
    /* زجاج شريط الهاتف (glisse) يقرأ المظهر المحسوم من data-theme، وإلا تبع مظهر الجهاز لا اختيار المستخدم. */
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    /* Chrome على أندرويد يدفع أغلى ثمنٍ لانكسار الزجاج: يبقى زجاجًا بلا انكسار. */
    if (/Android/i.test(navigator.userAgent)) document.documentElement.setAttribute('data-glisse-refraction', 'off');
    /* قبل وصول أنماط الحزمة: خلفية المحراب نفسها فلا تومض صفحة فاتحة. */
    var st = document.createElement('style');
    st.textContent = 'html[data-mizan-theme="mihrab"]{background:#101a16;color-scheme:dark}';
    (document.head || document.documentElement).appendChild(st);
  } catch (e) { /* لا شيء: السمة الفاتحة */ }
})();
