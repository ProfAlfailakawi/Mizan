/**
 * جسر بطاقة «دورك في الطابور» إلى الخادم (apple/ios/App/App/Screens/MizanCompanion.swift ← server/live-activity-push.ts).
 *
 * التطبيق الأصلي لا يملك جلسة ولا رمزًا: حين يحصل على توكن ActivityKit لبطاقته يسلّمه إلى الصفحة عبر
 * `window.__nativeLiveActivity.register(...)`، والصفحة — وهي صاحبة جلسة Firebase — تسجّله بجلسة المتسابق نفسه.
 * لا شيء غير هذين الفعلين، ولا يُمرَّر إلا ما يلزم: معرّف البطاقة، التوكن، معرّف وثيقة المتسابق، اللغة.
 * الخادم يتحقق من أن الوثيقة وثيقةُ صاحب الجلسة. في المتصفح وفي بيئة العرض لا يُركَّب شيء.
 */

export type LiveRegistrationInput = { activityId: string; token: string; participantId: string; language: 'ar' | 'en' };
export type LivePost = (path: string, body: Record<string, unknown>) => Promise<unknown>;

const TOKEN = /^[0-9a-fA-F]{64,200}$/;
const ACTIVITY = /^[A-Za-z0-9-]{8,160}$/;
const ID = /^[A-Za-z0-9_-]{1,128}$/;

/** Only the four fields the server needs, each in its own closed shape; anything else is refused. */
export function liveRegistrationFrom(input: unknown): LiveRegistrationInput | null {
  if (!input || typeof input !== 'object') return null;
  const x = input as Record<string, unknown>;
  const activityId = typeof x.activityId === 'string' ? x.activityId : '';
  const token = typeof x.token === 'string' ? x.token : '';
  const participantId = typeof x.participantId === 'string' ? x.participantId : '';
  if (!ACTIVITY.test(activityId) || !TOKEN.test(token) || !ID.test(participantId)) return null;
  return { activityId, token: token.toLowerCase(), participantId, language: x.language === 'en' ? 'en' : 'ar' };
}

/** Installs `window.__nativeLiveActivity`; returns the function that removes it (sign-out, unmount). */
export function installNativeLiveActivityBridge(post: LivePost, target: any = typeof window === 'undefined' ? undefined : window): () => void {
  if (!target) return () => undefined;
  const bridge = {
    async register(input: unknown): Promise<boolean> {
      const body = liveRegistrationFrom(input);
      if (!body) return false;
      try { await post('/api/live-activity/register', body); return true; } catch { return false; }
    },
    async unregister(input: unknown): Promise<boolean> {
      const activityId = input && typeof input === 'object' ? (input as Record<string, unknown>).activityId : undefined;
      if (typeof activityId !== 'string' || !ACTIVITY.test(activityId)) return false;
      try { await post('/api/live-activity/unregister', { activityId }); return true; } catch { return false; }
    },
  };
  target.__nativeLiveActivity = bridge;
  return () => { if (target.__nativeLiveActivity === bridge) delete target.__nativeLiveActivity; };
}
