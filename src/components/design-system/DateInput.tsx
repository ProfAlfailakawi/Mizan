import React, { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { useAppStore } from '../../lib/store';

/*
 * حقل التاريخ بشكل ميزان: المعروض تاريخٌ مكتوب بالعربية («12 مارس 2027») لا «dd/mm/yyyy»
 * المتصفّح، وتحته حقل `input` الأصلي نفسه (شفّاف فوقه) فيبقى المنتقي الأصلي في كل منصّة
 * ولوحةُ المفاتيح وقارئ الشاشة كما هي. القيمة المخزَّنة لا تتغيّر (YYYY-MM-DD).
 * ومن يكتب بلوحة المفاتيح تظهر له خانات الحقل الأصلي ليرى ما يكتب.
 */
export function formatDateValue(value: string, ar: boolean, withTime = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value || '');
  if (!m) return '';
  const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)));
  return new Intl.DateTimeFormat(ar ? 'ar-KW-u-nu-latn-ca-gregory' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(date);
}

type Props = { value: string; type?: 'date' | 'datetime-local'; className?: string; [attr: string]: any };

export const DateInput: React.FC<Props> = ({ value, type = 'date', className = '', onClick, onKeyDown, onBlur, onPointerDown, ...rest }) => {
  const ar = useAppStore().language === 'ar';
  const [typing, setTyping] = useState(false);
  const text = formatDateValue(value, ar, type === 'datetime-local');
  return (
    <span className={`mizan-input mizan-date ${typing ? 'is-typing' : ''} ${className}`}>
      <span aria-hidden="true" data-no-localize="true" className={`mizan-date-text ${text ? '' : 'is-empty'}`}>{text || (ar ? 'اختر التاريخ' : 'Choose a date')}</span>
      <CalendarDays aria-hidden="true" className="mizan-date-icon" />
      <input
        {...rest}
        type={type}
        value={value}
        className="mizan-date-native"
        onClick={e => { onClick?.(e); try { e.currentTarget.showPicker?.(); } catch { /* المتصفّح يفتح المنتقي بنفسه */ } }}
        onKeyDown={e => { onKeyDown?.(e); if (/^(\d|Arrow)/.test(e.key)) setTyping(true); }}
        onPointerDown={e => { onPointerDown?.(e); setTyping(false); }}
        onBlur={e => { onBlur?.(e); setTyping(false); }}
      />
    </span>
  );
};
