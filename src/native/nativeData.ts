/**
 * جسر بيانات القراءة إلى الشاشات الأصلية (apple/ios/App/App/Screens).
 *
 * البيانات تعيش في الصفحة (Firestore عبر المخزن، والإشعارات عبر الخادم برمز Firebase) ولا يملك
 * التطبيق الأصلي جلسةً ولا رمزًا: فالصفحة هي التي تنشر لقطةً للقراءة فقط، والغلاف يقرؤها كما
 * يقرأ وجهات التنقل (`window.__nativeData` + الحدث `native-data`). في المتصفح لا أثر لشيء من هذا.
 *
 * الإجراءات المسموحة من الشاشات الأصلية قائمةٌ مغلقة وآمنة (قراءة الإشعار فقط): كل إجراء ينادي
 * الدالة نفسها التي يستدعيها زرّه في الموقع، وما عداها لا يُنفَّذ.
 */
import type { NativeSnapshot } from './nativeSnapshot';

export type NativeNotificationRow = {
  id: string; title: string; body: string; category: string; priority: string;
  createdAt: string; sender: string; read: boolean; context: string;
  /** رسالةٌ من إنسانٍ غيره بلا رابط إجراء: يردّ عليها من الصفحة كما يفعل زرّها. */
  replyable: boolean;
};
export type NativeNotifications = { unread: number; rows: NativeNotificationRow[]; canCompose: boolean };
export type NativeDataParts = { snapshot?: NativeSnapshot | null; notifications?: NativeNotifications | null };
/**
 * قائمة مغلقة، ولا شيء فيها يمسّ درجةً أو نتيجةً أو سحبًا أو دورًا:
 *  - قراءة تنبيه أو الكل، وأرشفة تنبيه (صندوقه هو، بالمسار نفسه الذي يناديه زرّ الصفحة)؛
 *  - فتح نافذة الإشعارات في الصفحة للردّ أو لرسالة جديدة (الكتابة والإرسال يبقيان في الصفحة)؛
 *  - تبديل المسابقة الحالية بين مسابقات حساب الإدارة (`selectCompetition` نفسها في البحث السريع).
 */
export type NativeDataActions = {
  markNotificationRead?: (id: string) => void | Promise<void>;
  markAllNotificationsRead?: () => void | Promise<void>;
  archiveNotification?: (id: string) => void | Promise<void>;
  openNotificationReply?: (id: string) => void | Promise<void>;
  openNotificationCompose?: () => void | Promise<void>;
  selectCompetition?: (id: string) => void | Promise<void>;
};
export const NATIVE_DATA_ACTIONS = ['markNotificationRead', 'markAllNotificationsRead', 'archiveNotification', 'openNotificationReply', 'openNotificationCompose', 'selectCompetition'] as const;
const WITH_ID = new Set<string>(['markNotificationRead', 'archiveNotification', 'openNotificationReply', 'selectCompetition']);

let parts: NativeDataParts = {};
let actions: NativeDataActions = {};

function flush() {
  if (typeof window === 'undefined') return;
  const w = window as any;
  w.__nativeData = { ...parts };
  const out: Record<string, (arg?: unknown) => unknown> = {};
  for (const name of NATIVE_DATA_ACTIONS) {
    out[name] = (arg?: unknown) => {
      const fn = actions[name] as ((a?: string) => unknown) | undefined;
      if (!fn) return undefined;
      if (WITH_ID.has(name)) return typeof arg === 'string' && arg ? fn(arg) : undefined;
      return fn();
    };
  }
  w.__nativeDataActions = out;
  try { window.dispatchEvent(new Event('native-data')); } catch { /* */ }
}

export function setNativeDataPart<K extends keyof NativeDataParts>(key: K, value: NativeDataParts[K]) {
  if (JSON.stringify(parts[key] ?? null) === JSON.stringify(value ?? null)) return;
  parts = { ...parts, [key]: value };
  flush();
}

/** الخروج من الحساب: لا يبقى شيء من صاحبه في الصفحة ولا عند الغلاف. */
export function clearNativeData() {
  parts = {};
  flush();
}

export function registerNativeDataActions(next: NativeDataActions) {
  actions = { ...actions, ...next };
  flush();
  return () => { for (const k of Object.keys(next) as (keyof NativeDataActions)[]) if (actions[k] === next[k]) delete actions[k]; flush(); };
}

/** صفوف الإشعارات كما تعرضها الصفحة، مختصرةً لما تحتاجه الشاشة الأصلية. */
export function toNativeNotifications(rows: any[], unread: number, limit = 80, me: { id?: string; canCompose?: boolean } = {}): NativeNotifications {
  return {
    unread: Math.max(0, Number(unread) || 0),
    canCompose: !!me.canCompose,
    rows: rows.slice(0, limit).map(n => ({
      id: String(n.id), title: String(n.title || ''), body: String(n.body || '').slice(0, 600),
      category: String(n.category || ''), priority: String(n.priority || 'normal'), createdAt: String(n.createdAt || ''),
      sender: String(n.senderName || ''), read: !!n.readAt, context: String(n.contextLabel || ''),
      replyable: !n.actionHref && !!n.createdBy && n.createdBy !== 'MIZAN_SYSTEM' && n.createdBy !== me.id,
    })),
  };
}
