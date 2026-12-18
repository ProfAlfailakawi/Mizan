/*
 * العرض التجريبي داخل تطبيق Apple يبقى بعد إغلاقه. رايته في `sessionStorage`، وiOS يمحوها مع العملية،
 * فكان اختصار الشاشة الرئيسية يفتح الصفحة العامة وينتظر وجهاتٍ لا تأتي. تُحفظ نسخةٌ في `localStorage`
 * (للتطبيق وحده، لا للمتصفح) وتُعاد قبل أن يقرأها أحد. لا تُنسى إلا بالخروج من العرض.
 *
 * يُستورد أولًا في `main.tsx`: قبل `demo-transport` و`store`.
 */
import { isAppleNativeShell } from './appleNativeShell';

const MEMORY = 'mizan_app_demo_v1';
const KEPT = ['mizan_demo_active_v1', 'mizan_demo_server_id_v1', 'mizan_demo_role_v1'];
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function rememberAppDemo(): void {
  try {
    if (!isAppleNativeShell() || window.sessionStorage.getItem(KEPT[0]) !== 'true') return;
    const values = Object.fromEntries(KEPT.map((key) => [key, window.sessionStorage.getItem(key)]));
    window.localStorage.setItem(MEMORY, JSON.stringify({ at: Date.now(), values }));
  } catch { /* تخزينٌ محجوب: يبقى السلوك القديم */ }
}

export function forgetAppDemo(): void {
  try { window.localStorage.removeItem(MEMORY); } catch { /* لا يمنع الخروج */ }
}

export function resumeAppDemo(): void {
  try {
    if (!isAppleNativeShell() || window.sessionStorage.getItem(KEPT[0]) === 'true') return;
    const memory = JSON.parse(window.localStorage.getItem(MEMORY) || 'null') as { at?: number; values?: Record<string, string | null> } | null;
    if (!memory?.values || !(Date.now() - Number(memory.at) < MAX_AGE_MS)) return;
    for (const key of KEPT) {
      const value = memory.values[key];
      if (typeof value === 'string') window.sessionStorage.setItem(key, value);
    }
  } catch { /* نسخةٌ تالفة: لا عرض يُستأنف */ }
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  resumeAppDemo();
  /* الوجهات تُنشر بعد الدخول وبعد كل تبديل دور؛ والإخفاء يسبق إغلاق التطبيق. */
  window.addEventListener('native-nav', rememberAppDemo);
  window.addEventListener('pagehide', rememberAppDemo);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', rememberAppDemo);
}
