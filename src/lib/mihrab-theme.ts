/*
 * «وضع المحراب» — سمةٌ داكنة للتطبيق كله من ألوان القاعة (`--venue*`).
 *
 * تفضيلٌ لكل جهاز (لا بيانات مسابقة ولا كتابة إلى أي خادم): يُحفظ في التخزين المحلي إن
 * أمكن، ويُطبَّق علامةً على الجذر `html[data-mizan-theme="mihrab"]` قبل أول رسم. وغياب
 * التخزين يعني «تلقائي»: يتبع مظهر الجهاز. public/theme-boot.js يطبّق العلامة نفسها قبل أول
 * رسم، والتفضيل يُعلن للغلاف الأصلي themePref (auto|light|dark).
 */
import { publishThemePref } from '../native/nativeNav';

export type MizanTheme = 'light' | 'mihrab';
/** «المظهر»: تلقائي (الأصل، يتبع الجهاز) أو نهاري أو ليلي (المحراب). */
export type ThemePref = 'auto' | 'light' | 'dark';
const KEY = 'mizan.theme';
const EVENT = 'mizan:theme';

export function readTheme(): MizanTheme {
  // اختيار صريح من المستخدم يغلب دائمًا؛ وإلا يتبع ميزان مظهر الجهاز (فاتح/داكن) كما في تطبيقات أبل.
  try { const v = window.localStorage.getItem(KEY); if (v === 'mihrab' || v === 'light') return v; } catch { /* تخزين غير متاح */ }
  return systemPrefersDark() ? 'mihrab' : 'light';
}

function systemPrefersDark(): boolean {
  try { return !!window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches; } catch { return false; }
}

export function applyTheme(theme: MizanTheme): void {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  if (theme === 'mihrab') el.setAttribute('data-mizan-theme', 'mihrab');
  else el.removeAttribute('data-mizan-theme');
  // زجاج شريط الهاتف (glisse) يقرأ المظهر المحسوم من data-theme (light|dark).
  el.setAttribute('data-theme', theme === 'mihrab' ? 'dark' : 'light');
  // Two theme-color tags (light and dark, by media query) colour the bar before the bundle runs. Once the theme is resolved,
  // both carry its colour: a person who chose «نهاري» on a dark device must not get the dark bar from the second tag.
  const metas = Array.from(document.querySelectorAll('meta[name="theme-color"]'));
  for (const meta of metas) {
    if (!meta.getAttribute('data-light')) meta.setAttribute('data-light', metas[0].getAttribute('data-light') || metas[0].getAttribute('content') || '');
    meta.setAttribute('content', theme === 'mihrab' ? '#101a16' : meta.getAttribute('data-light') || '');
  }
}

export function setTheme(theme: MizanTheme): void {
  try { window.localStorage.setItem(KEY, theme); } catch { /* تخزين غير متاح: يبقى للجلسة */ }
  applyTheme(theme);
  announce(theme);
}

/** التفضيل المحفوظ: غياب المفتاح يعني «تلقائي». */
export function readThemePref(): ThemePref {
  try { const v = window.localStorage.getItem(KEY); if (v === 'mihrab') return 'dark'; if (v === 'light') return 'light'; } catch { /* */ }
  return 'auto';
}

export function setThemePref(pref: ThemePref): void {
  if (pref === 'auto') {
    try { window.localStorage.removeItem(KEY); } catch { /* */ }
    const t = readTheme(); applyTheme(t); announce(t);
  } else setTheme(pref === 'dark' ? 'mihrab' : 'light');
}

function announce(theme: MizanTheme): void {
  publishThemePref(readThemePref());
  window.dispatchEvent(new CustomEvent(EVENT, { detail: theme }));
}

export function installTheme(): void {
  if (typeof window === 'undefined') return;
  applyTheme(readTheme());
  publishThemePref(readThemePref());
  // بلا اختيار صريح: يتبدّل المظهر مع الجهاز لحظيًا.
  try {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => {
      let explicit = false; try { explicit = !!window.localStorage.getItem(KEY); } catch { /* */ }
      if (explicit) return;
      const t = readTheme(); applyTheme(t); window.dispatchEvent(new CustomEvent(EVENT, { detail: t }));
    };
    mq.addEventListener ? mq.addEventListener('change', sync) : mq.addListener(sync);
  } catch { /* متصفح قديم */ }
}

export function onThemeChange(fn: (t: MizanTheme) => void): () => void {
  const h = (e: Event) => fn((e as CustomEvent<MizanTheme>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
