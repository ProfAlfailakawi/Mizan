import { useEffect, useRef } from 'react';
import { publishNativeNav, setNativeNavBaseline, setNativeImmersive, type NativeNavItem } from './nativeNav';

/*
 * يعلن للغلاف الأصلي (NativeShell.swift) أقسام الشاشة الحالية: بلا واجهة، ولا يقرّر من يرى ماذا.
 * الاختيار ينادي الدالة نفسها التي يضغطها زرّ التبويب في الصفحة. مكوّنٌ لا خطّاف حتى يُوضع
 * في أي شاشة ولو سبقته مخارج مبكرة.
 */
export function NativeNav({ items, active, onOpen, baseline = false }: { items: NativeNavItem[]; active?: string | null; onOpen: (id: string) => void; baseline?: boolean }) {
  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  const idsRef = useRef<string[]>([]);
  idsRef.current = items.map(i => i.id);
  const key = JSON.stringify([items, active ?? null]);
  useEffect(() => {
    const state = { items, active: active ?? null };
    // معرّفٌ قديم (وجهة شاشة سابقة وصل متأخرًا) لا يُسلَّم للشاشة الحالية: كان يضع تبويبًا غير موجود فتنهار الصفحة.
    const actions = { open: (id: string) => { if (idsRef.current.includes(id)) openRef.current(id); } };
    if (baseline) setNativeNavBaseline(state, actions); else publishNativeNav(state, actions);
    return () => { if (baseline) setNativeNavBaseline(null); else publishNativeNav(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, baseline]);
  return null;
}

/** سطح عرض كامل (شاشة قاعة، كشك، حفل): يُخلي القشرة ما دام `on`. */
export function NativeImmersive({ on, id }: { on: boolean; id: string }) {
  useEffect(() => {
    setNativeImmersive(id, on);
    return () => setNativeImmersive(id, false);
  }, [on, id]);
  return null;
}
