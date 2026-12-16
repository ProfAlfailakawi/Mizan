/**
 * جسر بطاقة «دورك في الطابور» إلى الخادم (apple/ios/App/App/Screens/MizanLiveController.swift ← server/live-activity-push.ts).
 *
 * التطبيق الأصلي لا يملك جلسة ولا رمزًا: حين يحصل على توكن ActivityKit لبطاقته يسلّمه إلى الصفحة عبر
 * `window.__nativeLiveActivity.register(...)`، والصفحة — وهي صاحبة جلسة Firebase — تسجّله بجلسة صاحبها (متسابق أو محكّم).
 * لا شيء غير هذه الأفعال، ولا يُمرَّر إلا ما يلزم: معرّف البطاقة، التوكن، معرّف وثيقة المتسابق، اللغة، المسابقة، معرّف الجهاز.
 * الخادم يتحقق من أن الوثيقة وثيقةُ صاحب الجلسة، أو أن المحكّم على اللجنة. في المتصفح وفي بيئة العرض لا يُركَّب شيء.
 */

export type LiveRegistrationInput = { activityId: string; token: string; participantId?: string; role?: 'judge' | 'manager'; language: 'ar' | 'en'; deviceId?: string; competitionId?: string; v?: '2' | '3' };
export type LiveStartTokenInput = { token: string; participantId: string; deviceId: string; language: 'ar' | 'en'; os: string; competitionId?: string };
export type LivePost = (path: string, body: Record<string, unknown>) => Promise<unknown>;

const TOKEN = /^[0-9a-fA-F]{64,512}$/;
const ACTIVITY = /^[A-Za-z0-9-]{8,160}$/;
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const DEVICE = /^[A-Za-z0-9-]{8,80}$/;

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const optional = (x: Record<string, unknown>) => ({
  ...(DEVICE.test(text(x.deviceId)) ? { deviceId: text(x.deviceId) } : {}),
  ...(ID.test(text(x.competitionId)) ? { competitionId: text(x.competitionId) } : {}),
});

/** Only the fields the server needs, each in its own closed shape; anything else is refused. */
export function liveRegistrationFrom(input: unknown): LiveRegistrationInput | null {
  if (!input || typeof input !== 'object') return null;
  const x = input as Record<string, unknown>;
  const activityId = text(x.activityId);
  const token = text(x.token);
  const participantId = text(x.participantId);
  const judge = x.role === 'judge';
  const manager = x.role === 'manager';
  if (!ACTIVITY.test(activityId) || !TOKEN.test(token) || !(judge || manager || ID.test(participantId))) return null;
  return { activityId, token: token.toLowerCase(), ...(manager ? { role: 'manager' as const } : judge ? { role: 'judge' as const } : { participantId }), language: x.language === 'en' ? 'en' : 'ar', ...optional(x), ...(x.v === '3' && manager ? { v: '3' as const } : x.v === '2' ? { v: '2' as const } : {}) };
}

/** The push-to-start token of this device, for a participant only. */
export function liveStartTokenFrom(input: unknown): LiveStartTokenInput | null {
  if (!input || typeof input !== 'object') return null;
  const x = input as Record<string, unknown>;
  const token = text(x.token);
  const participantId = text(x.participantId);
  const deviceId = text(x.deviceId);
  if (!TOKEN.test(token) || !ID.test(participantId) || !DEVICE.test(deviceId)) return null;
  return { token: token.toLowerCase(), participantId, deviceId, language: x.language === 'en' ? 'en' : 'ar', os: /^\d{1,3}$/.test(text(x.os)) ? text(x.os) : '0', ...optional(x) };
}

/** Installs `window.__nativeLiveActivity`; returns the function that removes it (sign-out, unmount). */
export function installNativeLiveActivityBridge(post: LivePost, target: any = typeof window === 'undefined' ? undefined : window): () => void {
  if (!target) return () => undefined;
  const send = async (path: string, body: object | null) => {
    if (!body) return false;
    try { await post(path, body as Record<string, unknown>); return true; } catch { return false; }
  };
  const bridge = {
    register: (input: unknown) => send('/api/live-activity/register', liveRegistrationFrom(input)),
    startToken: (input: unknown) => send('/api/live-activity/start-token', liveStartTokenFrom(input)),
    async unregister(input: unknown): Promise<boolean> {
      const activityId = input && typeof input === 'object' ? (input as Record<string, unknown>).activityId : undefined;
      if (typeof activityId !== 'string' || !ACTIVITY.test(activityId)) return false;
      return send('/api/live-activity/unregister', { activityId });
    },
  };
  target.__nativeLiveActivity = bridge;
  return () => { if (target.__nativeLiveActivity === bridge) delete target.__nativeLiveActivity; };
}
