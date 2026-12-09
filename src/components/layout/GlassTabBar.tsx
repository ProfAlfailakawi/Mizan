import React from 'react';
import { TabBar } from 'glisse';

export type GlassTab = { id: string; label: string; icon: React.ComponentType<{ className?: string }> };

/*
 * شريط تبويبات الهاتف على قطعة زجاج واحدة (glisse TabBar) — للتنقّل فقط، وللهاتف فقط.
 *
 * يُرسم بجوار شريط التبويبات الأصلي (`.mizan-tabs.mz-has-glass`) لا مكانه: الأصلي يبقى كما هو
 * للحاسوب وللدوو وللوضع العرضي القصير، وCSS (dock-motion.css، قسم «الزجاج») يُظهر واحدًا منهما
 * فقط. و`mz-native-dup` يخفيه داخل تطبيق Apple كما يخفي الأصلي، و`data-duo="aside"` يضعه على
 * ورقة السياق بجوار الأصلي. الزجاج وليله وبدائل «تقليل الشفافية/الحركة» من glisse؛ الألوان من رموز ميزان.
 */
export function GlassTabBar({ tabs, active, onSelect, label, rtl, ...rest }: {
  tabs: GlassTab[];
  active: string;
  onSelect: (id: string) => void;
  label: string;
  /** صفحة من اليمين إلى اليسار: الوجهة الأولى تبقى في اليمين. */
  rtl: boolean;
  'data-duo'?: 'aside';
}) {
  // glisse 1.0.2 يضع عدسة الاختيار من الحافة اليسرى مهما كان الاتجاه، فتقع تحت dir="rtl" على التبويب
  // المعكوس. لذلك يُرسم الشريط من اليسار إلى اليمين وتُسلَّم له الوجهات معكوسةً في الصفحة العربية:
  // العين ترى الترتيب نفسه (الأولى في اليمين) والعدسة على تبويبها.
  const ordered = rtl ? [...tabs].reverse() : tabs;
  return (
    <div {...rest} className="mz-glassbar mz-native-dup no-print" data-tabs={tabs.length}>
      <TabBar
        dir="ltr"
        aria-label={label}
        value={active}
        onValueChange={onSelect}
        items={ordered.map((t) => {
          const Icon = t.icon;
          return { value: t.id, label: t.label, icon: <Icon aria-hidden="true" /> };
        })}
      />
    </div>
  );
}
