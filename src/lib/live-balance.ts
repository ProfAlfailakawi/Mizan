/**
 * «الميزان يميل حيًّا» — توقيع ميزان في لوحة المحكّم.
 *
 * الميزان فوق حصيلة الخصم: كفّتان متّزنتان ما دامت التلاوة بلا خصم، وكلّ ملاحظةٍ تُثقل كفّة
 * «الخصم» فيميل العاتق نحوها بقدر نسبة الخصم من الدرجة الكاملة. الميلُ محدود (لا ينقلب الميزان)،
 * ويعود إلى الاتزان حين تُلغى الملاحظة.
 *
 * التحكيم الأعمى: إن كانت السياسة تخفي الحصيلة عن المحكّم فالميزان يبقى متّزنًا — لا يكشف شيئًا.
 */
export const BALANCE_MAX_TILT = 14;

export function balanceTilt(deductions: number, fullScore: number, visible = true): number {
  if (!visible) return 0;
  const loss = Number.isFinite(deductions) ? Math.max(0, deductions) : 0;
  const full = Number.isFinite(fullScore) && fullScore > 0 ? fullScore : 100;
  if (loss === 0) return 0;
  // جذرٌ يجعل أول الخصم محسوسًا ولا يبلغ الحدّ إلا عند ربع الدرجة.
  const share = Math.min(1, Math.sqrt(Math.min(1, loss / (full * 0.25))));
  return Math.round(share * BALANCE_MAX_TILT * 10) / 10;
}

/** سطرٌ مقروءٌ لقارئ الشاشة. */
export function balanceLabel(deductions: number, fullScore: number, visible = true): string {
  if (!visible) return 'الميزان — الحصيلة مخفية في هذه المسابقة';
  const tilt = balanceTilt(deductions, fullScore, visible);
  if (tilt === 0) return 'الميزان متّزن — لا خصم';
  return tilt >= BALANCE_MAX_TILT ? 'الميزان مائلٌ بشدّة نحو الخصم' : 'الميزان يميل نحو الخصم';
}
