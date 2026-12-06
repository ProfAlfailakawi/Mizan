/* «المظهر» قبل أول رسم: يقرأ التفضيل المحفوظ (src/lib/mihrab-theme.ts) فإن غاب تبع مظهر الجهاز.
   ملف خارجي متزامن في <head> لأن سياسة المحتوى تمنع السكربتات المضمّنة. */
(function () {
  try {
    var v = null;
    try { v = localStorage.getItem('mizan.theme'); } catch (e) { /* تخزين غير متاح */ }
    var dark = v === 'mihrab' || (v !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.setAttribute('data-mizan-theme', 'mihrab');
    /* قبل وصول أنماط الحزمة: خلفية المحراب نفسها فلا تومض صفحة فاتحة. */
    var st = document.createElement('style');
    st.textContent = 'html[data-mizan-theme="mihrab"]{background:#101a16;color-scheme:dark}';
    (document.head || document.documentElement).appendChild(st);
  } catch (e) { /* لا شيء: السمة الفاتحة */ }
})();
