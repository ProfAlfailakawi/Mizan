/**
 * جسر ودجت الشاشة الرئيسية: التطبيق الأصلي لا يملك جلسة، فيصنع مفتاح قراءة ويسلّمه للصفحة لتسجّله بجلسة صاحبها
 * (apple/ios/App/App/Screens/MizanWidgetSync.swift ← server/widget-reading.ts).
 *
 * لا يُمرَّر إلا ما يلزم، ولا يُسجَّل شيء إن كان الحساب الذي أعدّ التطبيقُ الطلبَ له غيرَ الحساب الداخل الآن.
 */
export type WidgetEnrollment = { key: string; language: 'ar' | 'en'; deviceId: string; competitionId?: string; participantId?: string; device?: string };

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const text = (v: unknown) => (typeof v === 'string' ? v : '');

export function widgetEnrollmentFrom(input: unknown, account: string): WidgetEnrollment | null {
  if (!input || typeof input !== 'object') return null;
  const x = input as Record<string, unknown>;
  const key = text(x.key);
  const deviceId = text(x.deviceId);
  if (!account || text(x.account) !== account || !/^[a-f0-9]{64}$/.test(key) || !/^[A-Za-z0-9-]{8,80}$/.test(deviceId)) return null;
  return {
    key, deviceId, language: x.language === 'en' ? 'en' : 'ar',
    ...(ID.test(text(x.competitionId)) ? { competitionId: text(x.competitionId) } : {}),
    ...(ID.test(text(x.participantId)) ? { participantId: text(x.participantId) } : {}),
    ...(/^[a-f0-9]{64,400}$/.test(text(x.device)) ? { device: text(x.device) } : {}),
  };
}

/** Installs `window.__nativeWidget`; returns the function that removes it (sign-out, another account). */
export function installNativeWidgetBridge(account: string, post: (body: WidgetEnrollment) => Promise<unknown>, target: any = typeof window === 'undefined' ? undefined : window): () => void {
  if (!target) return () => undefined;
  const bridge = {
    async enroll(input: unknown): Promise<boolean> {
      const body = widgetEnrollmentFrom(input, account);
      if (!body) return false;
      try { await post(body); return true; } catch { return false; }
    },
  };
  target.__nativeWidget = bridge;
  return () => { if (target.__nativeWidget === bridge) delete target.__nativeWidget; };
}
