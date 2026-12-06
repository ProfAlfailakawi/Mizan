import React, { useEffect, useState } from 'react';
import { Moon, Sun, SunMoon } from 'lucide-react';
import { onThemeChange, readThemePref, setThemePref, type ThemePref } from '../../lib/mihrab-theme';

/*
 * «المظهر» في ميزان: تلقائي (الأصل، يتبع الجهاز) أو نهاري أو ليلي (وضع المحراب).
 * ملف خفيف بلا متجر ولا نوافذ، كي تستعمله صفحة التعريف دون أن تحمل التطبيق كله.
 */

const PREF_ORDER: ThemePref[] = ['auto', 'light', 'dark'];
const prefLabel = (p: ThemePref, ar: boolean) =>
  p === 'auto' ? (ar ? 'تلقائي' : 'Auto') : p === 'light' ? (ar ? 'نهاري' : 'Light') : (ar ? 'ليلي' : 'Dark');
const PrefIcon: React.FC<{ p: ThemePref; className?: string }> = ({ p, className = 'w-4 h-4' }) =>
  p === 'auto' ? <SunMoon className={className} aria-hidden="true" /> : p === 'light' ? <Sun className={className} aria-hidden="true" /> : <Moon className={className} aria-hidden="true" />;

/** «المظهر»: تلقائي (الأصل، يتبع الجهاز) أو نهاري أو ليلي (وضع المحراب). */
export function useThemePref(): [ThemePref, (p: ThemePref) => void] {
  const [pref, set] = useState<ThemePref>(() => (typeof window === 'undefined' ? 'auto' : readThemePref()));
  useEffect(() => onThemeChange(() => set(readThemePref())), []);
  return [pref, (p) => { setThemePref(p); set(p); }];
}

/** زر الترويسة: يدور بين الخيارات الثلاثة، واسمه يعلن الحالي. */
export const MihrabToggle: React.FC<{ ar: boolean; className?: string }> = ({ ar, className = '' }) => {
  const [pref, choose] = useThemePref();
  const next = PREF_ORDER[(PREF_ORDER.indexOf(pref) + 1) % PREF_ORDER.length];
  const label = ar ? `المظهر: ${prefLabel(pref, ar)} — للتبديل إلى ${prefLabel(next, ar)}` : `Appearance: ${prefLabel(pref, ar)} — switch to ${prefLabel(next, ar)}`;
  return (
    <button type="button" onClick={() => choose(next)} title={label} aria-label={label}
      className={`mz-vw-iconbtn min-w-11 h-11 items-center justify-center rounded-xl hover:bg-[#efede7] text-[color:var(--muted)] ${className}`}>
      <PrefIcon p={pref} />
    </button>
  );
};

/** «المظهر» بخياراته الثلاثة، ظاهرا في نافذة الإتاحة والمظهر. */
export const ThemePrefChoice: React.FC<{ ar: boolean }> = ({ ar }) => {
  const [pref, choose] = useThemePref();
  const title = ar ? 'المظهر' : 'Appearance';
  return (
    <div className="mt-2 rounded-xl border border-[#dedcd5] bg-white p-3">
      <p id="mz-theme-pref-title" className="text-xs font-black text-[#3f4742] mb-2">{title}</p>
      <div role="radiogroup" aria-labelledby="mz-theme-pref-title" className="grid grid-cols-3 gap-1.5">
        {PREF_ORDER.map((p) => (
          <button key={p} type="button" role="radio" aria-checked={pref === p} onClick={() => choose(p)}
            className={`min-h-11 rounded-lg border px-2 text-xs font-black inline-flex items-center justify-center gap-1.5 ${pref === p ? 'bg-[var(--emerald-soft)] border-[#9db5ab] text-[color:var(--emerald)]' : 'bg-white border-[#dedcd5] text-[#3f4742] hover:bg-[#f2f0ea]'}`}>
            <PrefIcon p={p} />{prefLabel(p, ar)}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] font-bold text-[color:var(--muted)]">{ar ? 'التلقائي يتبع مظهر جهازك، والليلي هو وضع المحراب من ألوان القاعة.' : 'Auto follows your device; Dark is the Mihrab theme from the hall colours.'}</p>
    </div>
  );
};

