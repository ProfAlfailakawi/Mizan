import { useMemo } from 'react';
import { NativeNav } from './NativeNavPublisher';
import type { NativeNavItem } from './nativeNav';

/*
 * وجهة كل دور في القشرة الأصلية (NativeShell.swift) حين لا تنشر شاشته أقسامًا بنفسها.
 *
 * كانت القشرة تُنشر لمدير المسابقة وحده، فيرى بقية الأدوار الصفحة عارية بلا تبويبات ولا
 * شريط جانبي ولا حساب ولا بحث ولا اختيار مظهر. هذه الوجهة الواحدة (والحساب والبحث والمظهر
 * تحتها من الترويسة) تُدخل كل حساب مسجَّل في القشرة نفسها دون أن تمنح أحدًا شيئًا: الاسم
 * وصفٌ للشاشة التي يراها الدور أصلًا، ولا تُفتح بها صلاحية ولا مسار.
 *
 * بلا وجهة عمدًا: «مشغّل البثّ» (سطح عرض ملء الشاشة) والدور غير المُسنَد (لا شاشة له).
 */
const HOME: Record<string, { ar: string; en: string; symbol: string }> = {
  super_admin: { ar: 'غرفة القيادة', en: 'Control tower', symbol: 'gauge' },
  operator_owner: { ar: 'مساحة المشغّل', en: 'Operator workspace', symbol: 'building.2' },
  operator_admin: { ar: 'مساحة المشغّل', en: 'Operator workspace', symbol: 'building.2' },
  org_admin: { ar: 'مسابقات الجهة', en: 'Organization', symbol: 'building.columns' },
  branch_admin: { ar: 'مسابقات الجهة', en: 'Organization', symbol: 'building.columns' },
  storage_admin: { ar: 'الجهة', en: 'Organization', symbol: 'building.columns' },
  billing_admin: { ar: 'الجهة', en: 'Organization', symbol: 'building.columns' },
  comp_admin: { ar: 'المسابقة', en: 'Competition', symbol: 'square.grid.2x2' },
  head_judge: { ar: 'رئاسة التحكيم', en: 'Head judge', symbol: 'checkmark.seal' },
  judge: { ar: 'التحكيم', en: 'Judging', symbol: 'hammer' },
  ops_manager: { ar: 'مركز العمليات', en: 'Command center', symbol: 'dot.radiowaves.left.and.right' },
  exception_host: { ar: 'مكتب الاستثناءات', en: 'Exception desk', symbol: 'person.crop.circle.badge.exclamationmark' },
  delegation_manager: { ar: 'الوفد', en: 'Delegation', symbol: 'person.3' },
  participant: { ar: 'دورك', en: 'Your turn', symbol: 'mappin.and.ellipse' },
  guardian: { ar: 'ابني في المسابقة', en: 'Your child', symbol: 'figure.and.child.holdinghands' },
  auditor: { ar: 'دفتر الأدلة', en: 'Evidence ledger', symbol: 'list.bullet.rectangle' },
  support_agent: { ar: 'طلبات الدعم', en: 'Support', symbol: 'lifepreserver' },
};

export const hasNativeHome = (role: string) => role in HOME;

export function RoleBaseline({ role, ar }: { role: string; ar: boolean }) {
  const items = useMemo<NativeNavItem[]>(() => {
    const h = HOME[role];
    return h ? [{ id: 'home', label: ar ? h.ar : h.en, symbol: h.symbol, tab: true }] : [];
  }, [role, ar]);
  return <NativeNav baseline items={items} active="home" onOpen={() => { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { window.scrollTo(0, 0); } }} />;
}
