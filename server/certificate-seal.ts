import type { ResultSealRegistry, SealRegistryRecord } from './result-seal-registry';

/*
 * الشهادةُ تُنشر لنتيجةٍ ختمها الخادم، لا لرقمٍ يكتبه مديرُ المسابقة.
 *
 * كان النشرُ يصدّق ما في الطلب: من يبني بصماتٍ متّسقةً مع نفسها ينال «أصيلة» بلا نتيجة.
 * فتُطابَق هنا بسجلّ الأختام: الختمُ موجود، وهو آخرُ ختمٍ لهذا المتسابق، والدرجةُ درجتُه.
 * المركزُ والاسمُ ليسا في الختم، فلا يشهد لهما هذا الفحص.
 */
export type CertificateSealCheck =
  | { ok: true; seal: SealRegistryRecord }
  | { ok: false; code: 'CERTIFICATE_RESULT_NOT_SEALED' | 'CERTIFICATE_SEAL_SUPERSEDED' | 'CERTIFICATE_SCORE_MISMATCH' | 'CERTIFICATE_PROOF_MISMATCH' };

const sameScore = (a: unknown, b: number) => typeof a === 'number' && Number.isFinite(a) && Math.abs(a - b) < 1e-6;

export function checkCertificateSeal(registry: ResultSealRegistry, body: any): CertificateSealCheck {
  const organizationId = String(body?.organizationId || ''), competitionId = String(body?.competitionId || '');
  const reference = String(body?.resultSealReference || '').replace(/^SHA256:/, '');
  const seal = registry.findBySeal(organizationId, competitionId, reference);
  if (!seal) return { ok: false, code: 'CERTIFICATE_RESULT_NOT_SEALED' };
  if (registry.latestFor(organizationId, competitionId, seal.participantId)?.sealSha256 !== seal.sealSha256)
    return { ok: false, code: 'CERTIFICATE_SEAL_SUPERSEDED' };
  /* الدرجةُ قد تُحجب عن الشهادة بسياستها؛ فإن أُظهرت فهي درجةُ الختم. */
  const shown = body?.disclosed?.finalScore;
  if (shown !== undefined && shown !== null && !sameScore(shown, seal.finalScore)) return { ok: false, code: 'CERTIFICATE_SCORE_MISMATCH' };
  let leaf: any;
  try { leaf = JSON.parse(String(body?.merkleLeafMaterial || ''))?.disclosed; } catch { leaf = null; }
  if (!leaf || !sameScore(leaf.finalScore, seal.finalScore) || String(leaf.participantCode || '') !== String(body?.disclosed?.participantCode || ''))
    return { ok: false, code: 'CERTIFICATE_PROOF_MISMATCH' };
  return { ok: true, seal };
}
