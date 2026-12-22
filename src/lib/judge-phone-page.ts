/*
 * صفحةُ المصحف في قمرة المحكّم على الهاتف.
 *
 * الصفحةُ بعرض الشاشة أطولُ من الجزء الظاهر من الورقة، فيُحسب هنا كم تُمرَّر الورقةُ ليظهر
 * سطرُ الموضع. حسابٌ خالص: لا يمسّ الصفحةَ ولا نصَّها ولا ترتيبَها.
 */

/** حيث تتكدّس القمرة (الورقةُ فوق واللوحةُ تحت)، وحيث يقصُر الارتفاع فتُمرَّر الورقةُ أصلًا: iPhone Duo
 *  مفتوحًا والهاتفُ عرضًا. والحدّان هما حدّا `.mizan-judge-paper` في index.css. */
export const JUDGE_PHONE_QUERY = '(max-width: 599.98px), (max-width: 1023px) and (max-height: 720px)';

/* حيّزُ الأسطر من ارتفاع صفحة المصحف، كما تحسبه عدسةُ الموضع (`FocusLens`). */
const TEXT_TOP = 0.085;
const TEXT_HEIGHT = 0.83;

export interface LineScrollInput {
  pageTop: number;
  pageHeight: number;
  line: number;
  lineCount: number;
  viewTop: number;
  viewBottom: number;
}

/** مقدارُ التمرير بالبكسل ليظهر السطرُ ومعه سطرٌ قبله؛ وصفرٌ حين يكون ظاهرًا أصلًا. */
export function lineScrollDelta({ pageTop, pageHeight, line, lineCount, viewTop, viewBottom }: LineScrollInput): number {
  if (!(pageHeight > 0) || !(viewBottom > viewTop)) return 0;
  const total = Math.max(1, lineCount);
  const at = Math.min(total, Math.max(1, line));
  const step = (pageHeight * TEXT_HEIGHT) / total;
  const top = pageTop + pageHeight * TEXT_TOP + (at - 1) * step;
  if (top >= viewTop && top + 2 * step <= viewBottom) return 0;
  return Math.round(top - step - viewTop);
}
