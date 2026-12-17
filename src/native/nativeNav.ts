/**
 * جسر الغلاف الأصلي لتطبيق Apple (apple/ios/App/App/NativeShell.swift).
 *
 * الغلاف لا يقرّر ما يحقّ لأحد فتحه: يعرض فقط الوجهات التي تعلنها الصفحة هنا
 * للحساب الداخل، وحين تُختار يستدعي الدالة نفسها التي يستدعيها زرّها في الموقع.
 * في المتصفح لا أثر لشيء من هذا (لا يقرؤه أحد).
 */
export type NativeNavItem = {
  id: string;
  label: string;
  /** اسم رمز SF Symbols للتبويب الأصلي. */
  symbol: string;
  badge?: number;
  /** يظهر في شريط تبويبات iPhone (أربعة على الأكثر)، والباقي تحت «المزيد». */
  tab?: boolean;
  /** عنوان القسم في «المزيد» والشريط الجانبي. */
  group?: string;
};
export type NativeNavState = {
  items: NativeNavItem[];
  active?: string | null;
  themePref?: "light" | "dark" | "auto" | null;
  search?: boolean;
};
export type NativeNavActions = { open: (id: string) => void; account?: () => void; search?: () => void };
/** ما يقدّمه الغلاف لكل دور: الحساب والبحث من ترويسة التطبيق نفسها لا من كل شاشة. */
export type NativeNavBase = { account?: () => void; search?: () => void };

export type ThemePref = "light" | "dark" | "auto";

type Pub = { state: NativeNavState; actions?: NativeNavActions };
const noop = () => {};
// الشاشة الحالية تنشر أقسامها (page)، والدور نفسه ينشر وجهة افتراضية (baseline) تبقى
// حين لا تنشر الشاشة شيئًا. «الغامر» (immersive) يُخلي الغلاف كله لسطوح العرض.
let page: Pub | null = null;
let baseline: Pub | null = null;
let base: NativeNavBase = {};
const immersive = new Set<string>();
// وجهةٌ طُلبت قبل أن تنشرها الشاشة (فتح التطبيق من اختصار أيقونته: الأقسام تُركَّب بعد وجهة الدور).
// تنتظر حتى تظهر في وجهات الحساب نفسه ثم تُفتح مرة واحدة. أيّ لمسة أو ضغطة من المستخدم تلغيها.
const OPEN_WAIT_MS = 20000;
let waiting: { id: string; until: number } | null = null;
let watching = false;
const dropWaiting = () => { waiting = null; };

function flush() {
  if (typeof window === "undefined") return;
  const w = window as any;
  const src = immersive.size > 0 ? null : page ?? baseline;
  const state: NativeNavState = src?.state ?? { items: [] };
  const hasItems = state.items.length > 0;
  w.__nativeNav = {
    ...state,
    search: hasItems ? (state.search ?? !!base.search) : false,
    themePref: state.themePref ?? w.__themePref ?? null,
  };
  // الفعل يُقرأ لحظة الضغط: الترويسة قد تُركَّب بعد الشاشة التي نشرت.
  w.__nativeNavActions = {
    open: (id: string) => {
      if (state.items.some((i) => i.id === id)) {
        waiting = null;
        (src?.actions?.open ?? noop)(id);
        return;
      }
      waiting = { id, until: Date.now() + OPEN_WAIT_MS };
      if (!watching) {
        watching = true;
        w.addEventListener?.("pointerdown", dropWaiting, true);
        w.addEventListener?.("keydown", dropWaiting, true);
      }
    },
    account: () => (src?.actions?.account ?? base.account ?? noop)(),
    search: () => (src?.actions?.search ?? base.search ?? noop)(),
  };
  try {
    window.dispatchEvent(new Event("native-nav"));
  } catch {}
  const due = waiting;
  if (due && state.items.some((i) => i.id === due.id)) {
    // بعد اكتمال تركيب الشاشة التي نشرت للتو.
    setTimeout(() => {
      if (waiting !== due) return;
      waiting = null;
      if (Date.now() <= due.until) w.__nativeNavActions?.open(due.id);
    }, 0);
  }
}

/** «المظهر» الذي اختاره المستخدم يبقى معلَنا للغلاف أيا كانت الصفحة التي تنشر وجهاتها. */
export function publishThemePref(pref: ThemePref) {
  if (typeof window === "undefined") return;
  (window as any).__themePref = pref;
  flush();
}

/** الشاشة الحالية تنشر وجهاتها (أقسامها). `null` يرفعها فتعود الوجهة الافتراضية للدور. */
export function publishNativeNav(state: NativeNavState | null, actions?: NativeNavActions) {
  page = state && state.items.length ? { state, actions } : null;
  flush();
}

/** وجهة الدور الافتراضية: تضمن أن كل حساب مسجَّل يأخذ القشرة حتى لو لم تنشر شاشته أقسامًا. */
export function setNativeNavBaseline(state: NativeNavState | null, actions?: NativeNavActions) {
  baseline = state && state.items.length ? { state, actions } : null;
  flush();
}

/** الحساب والبحث (من الترويسة) يخدمان كل الشاشات. */
export function registerNativeBase(next: NativeNavBase) {
  base = next;
  flush();
  return () => {
    if (base === next) {
      base = {};
      flush();
    }
  };
}

/** سطح عرض ملء الشاشة (شاشة قاعة، حفل): بلا قشرة ما دام مفتوحًا. */
export function setNativeImmersive(key: string, on: boolean) {
  if (on) immersive.add(key);
  else immersive.delete(key);
  flush();
}

/** داخل تطبيق Apple: html[data-native-shell] = "tabs" | "stack" | "split". */
export function isInNativeShell() {
  return typeof document !== "undefined" && document.documentElement.hasAttribute("data-native-shell");
}
