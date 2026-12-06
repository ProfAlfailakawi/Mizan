import React, { useState } from 'react';
import { Accessibility } from 'lucide-react';
import { useAppStore } from '../../lib/store';
import { Modal } from '../design-system/Modal';
import { AccessibilityChoices } from '../design-system/AccessibilityControls';
import { ThemePrefChoice } from './ThemePrefControls';
export { MihrabToggle, ThemePrefChoice, useThemePref } from './ThemePrefControls';

/*
 * زرّ الإتاحة في الترويسة لكل الأدوار: يفتح عناصر «الإتاحة الهادئة» نفسها التي كانت في
 * تبويب مالك المنصة وحده (`AccessibilityChoices` — مصدرٌ واحد لا نسخة)، ومعها مفتاح
 * «وضع المحراب». وزرّ المحراب المستقل يظهر بجانبه من العرض المتوسط فما فوق.
 */

export const AccessibilityButton: React.FC<{ variant?: 'icon' | 'menu'; className?: string }> = ({ variant = 'icon', className = '' }) => {
  const s = useAppStore();
  const ar = s.language === 'ar';
  const [open, setOpen] = useState(false);
  const label = ar ? 'الإتاحة والمظهر' : 'Accessibility and appearance';
  return (
    <>
      {variant === 'menu'
        ? <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#3f4742] hover:bg-[#f2f0ea] text-start ${className}`}><Accessibility className="w-4 h-4 text-[color:var(--muted)]" />{label}</button>
        : <button type="button" onClick={() => setOpen(true)} title={label} aria-label={label} aria-haspopup="dialog"
          className={`mz-vw-iconbtn min-w-11 h-11 items-center justify-center rounded-xl hover:bg-[#efede7] text-[color:var(--muted)] ${className || 'inline-flex'}`}>
          <Accessibility className="w-4 h-4" />
        </button>}
      <Modal isOpen={open} onClose={() => setOpen(false)} title={label} subtitle={ar ? 'تكيّف هادئ بلا تصنيف للمستخدم.' : 'Quiet adaptation without labeling the person.'} maxWidth="md">
        <AccessibilityChoices s={s} ar={ar} />
        <ThemePrefChoice ar={ar} />
      </Modal>
    </>
  );
};
