import React from 'react';
import { LogOut, UserRound } from 'lucide-react';
import { useAppStore } from '../../lib/store';
import { Modal } from '../design-system/Modal';
import { AccessibilityChoices } from '../design-system/AccessibilityControls';
import { LanguageSwitcher } from '../design-system/LanguageSwitcher';
import { ThemePrefChoice } from './ThemePrefControls';

/*
 * «الحساب والإعدادات» في القشرة الأصلية: صفّ «الحساب» في «المزيد» والشريط الجانبي ينادي هذه النافذة.
 * تجمع ما كان موزَّعًا على أزرار الترويسة (المظهر، الإتاحة، اللغة، الحساب، الخروج) بلا ميزة جديدة
 * ولا صلاحية: كل زرّ فيها هو نفسه الذي في الترويسة.
 */
export const NativeAccountSheet: React.FC<{ onClose: () => void; onAccount: () => void; onSignOut: () => void }> = ({ onClose, onAccount, onSignOut }) => {
  const s = useAppStore();
  const ar = s.language === 'ar';
  const person = (ar ? (s.currentUser.nameArabic || s.currentUser.name) : s.currentUser.name)?.trim();
  return (
    <Modal isOpen onClose={onClose} title={ar ? 'الحساب والإعدادات' : 'Account & settings'} subtitle={person || undefined} maxWidth="md">
      <div dir={ar ? 'rtl' : 'ltr'} className="space-y-5" data-testid="native-account-sheet">
        <ThemePrefChoice ar={ar} />
        <section aria-label={ar ? 'الإتاحة' : 'Accessibility'} className="space-y-2">
          <h4 className="text-xs font-black text-[#3f4742]">{ar ? 'الإتاحة' : 'Accessibility'}</h4>
          <AccessibilityChoices s={s} ar={ar} />
        </section>
        <section aria-label={ar ? 'اللغة' : 'Language'} className="flex items-center justify-between gap-3">
          <h4 className="text-xs font-black text-[#3f4742]">{ar ? 'اللغة' : 'Language'}</h4>
          <LanguageSwitcher compact />
        </section>
        <div className="grid gap-2">
          <button type="button" onClick={onAccount} className="min-h-11 rounded-xl border border-[#DFDED7] px-3 text-sm font-black text-[#3f4742] inline-flex items-center justify-center gap-2"><UserRound className="w-4 h-4" aria-hidden="true" />{ar ? 'حسابي' : 'My account'}</button>
          <button type="button" onClick={onSignOut} className="min-h-11 rounded-xl border border-[#e3cfca] bg-[#F9F0EE] px-3 text-sm font-black text-[#8a4f45] inline-flex items-center justify-center gap-2"><LogOut className="w-4 h-4" aria-hidden="true" />{ar ? 'تسجيل الخروج' : 'Sign out'}</button>
        </div>
      </div>
    </Modal>
  );
};
