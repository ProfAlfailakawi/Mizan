/** A guardian pass is a bearer link. Never substitute a participant code or hash. */
export function guardianFollowUrl(origin: string, competitionId: string, token?: string): string | null {
  if (!origin || !competitionId || !token || !/^mz_guardian_[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const base = new URL(origin);
    if (base.protocol !== 'https:' && base.hostname !== 'localhost') return null;
    return `${base.origin}/#guardian?comp=${encodeURIComponent(competitionId)}&key=${encodeURIComponent(token)}`;
  } catch { return null; }
}
