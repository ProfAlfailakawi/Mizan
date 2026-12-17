// ودجت الشاشة الرئيسية في أندرويد (google/android/GlanceKit). الصفحة هي صاحبة الجلسة: تعطي الغلاف إثبات الدخول
// ليصنع مفتاحاً للقراءة فقط (لا يصل المفتاح إلى الصفحة)، وتمسحه عند الخروج أو تبديل الحساب.
export type GlancePlugin = {
  enroll(options: { owner: string; proof: Record<string, string>; headers: Record<string, string> }): Promise<void>;
  clear(): Promise<void>;
};

export function androidGlancePlugin(): GlancePlugin | null {
  const cap = (globalThis as any).Capacitor;
  return cap?.getPlatform?.() === 'android' ? (cap.Plugins?.Glance as GlancePlugin) || null : null;
}

type AuthLike = { currentUser: { uid: string; getIdToken(): Promise<string> } | null };

/**
 * Clears on sign-out and on a change of account. `subscribe` is Firebase's onAuthStateChanged, which speaks only once the
 * sign-in is settled: a page still loading wipes nothing.
 */
export function watchGlanceAccount(subscribe: (next: (user: { uid: string } | null) => void) => () => void, glance = androidGlancePlugin()): () => void {
  if (!glance) return () => {};
  let last = '';
  return subscribe((user) => {
    if (!user || (last && last !== user.uid)) void glance.clear().catch(() => {});
    last = user?.uid ?? '';
  });
}

/** Gives the widgets a participant's key; the shell ignores a repeat and does nothing while no widget is placed. */
export async function enrollGlance(auth: AuthLike, account: string, proof: Record<string, string>, glance = androidGlancePlugin()): Promise<void> {
  const user = auth.currentUser;
  if (!glance || !user || user.uid !== account) return;
  try {
    const token = await user.getIdToken();
    // Signed out or switched while the token was on its way.
    if (!token || auth.currentUser?.uid !== account) return;
    await glance.enroll({ owner: account, proof, headers: { authorization: `Bearer ${token}` } });
  } catch { /* an older shell or no network: the next opening tries again */ }
}
