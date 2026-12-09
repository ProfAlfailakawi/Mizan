/**
 * True only inside the iOS app (Capacitor hosted mode), never on the website.
 * Capacitor injects `window.Capacitor`; always false on the web, SSR and tests.
 */
export function isAppleIOSShell(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const cap = (window as any).Capacitor;
    return !!(cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'ios');
  } catch {
    return false;
  }
}

/**
 * True only inside the Mac app (apple/macos): its web view sets `window.__mizanMacShell` before any page
 * script runs and registers the `nativeShell` message handler the native screens read through. Both must be
 * there, so a page in a browser that merely defines the flag is still the website.
 */
export function isAppleMacShell(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const w = window as any;
    return w.__mizanMacShell === true && !!w.webkit?.messageHandlers?.nativeShell;
  } catch {
    return false;
  }
}

/**
 * Inside one of the Apple apps (iPhone/iPad or Mac). The App Store rules are the same for both (no plan, price
 * or payment-gateway surface), and both read the page's read-only snapshot for their native screens.
 */
export function isAppleNativeShell(): boolean {
  return isAppleIOSShell() || isAppleMacShell();
}
