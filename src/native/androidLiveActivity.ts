export type MizanLiveFcmPlugin = {
  getToken(): Promise<{ token?: string; deviceId?: string; canPost?: boolean }>;
  getDeviceId(): Promise<{ deviceId?: string }>;
};

export function androidLiveFcmPlugin(): MizanLiveFcmPlugin | null {
  try {
    const cap = (globalThis as any).window?.Capacitor;
    return cap?.isNativePlatform?.() && cap.getPlatform?.() === 'android'
      ? (cap.Plugins?.MizanLiveFcm as MizanLiveFcmPlugin) || null
      : null;
  } catch { return null; }
}
