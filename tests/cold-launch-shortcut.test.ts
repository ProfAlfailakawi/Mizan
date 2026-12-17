// اختصار أيقونة التطبيق عند فتحه من الإغلاق: الوجهة تُطلب وليس منشورًا بعد إلا وجهة الدور.
import test from 'node:test';
import assert from 'node:assert/strict';

const g = globalThis as any;
const fresh = async () => {
  const listeners: Record<string, () => void> = {};
  g.window = {
    dispatchEvent() { return true; },
    addEventListener(type: string, fn: () => void) { listeners[type] = fn; },
  };
  g.Event = class { constructor(public type: string) {} };
  return { n: await import('../src/native/nativeNav'), listeners };
};
const item = (id: string) => ({ id, label: id, symbol: 'circle', tab: true });
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

test('cold start: a section asked for before its screen publishes it opens once, when listed', async () => {
  const { n, listeners } = await fresh();
  const opened: string[] = [];
  const publish = () => n.publishNativeNav({ items: [item('overview'), item('judging')] }, { open: (id) => opened.push(id) });

  n.setNativeNavBaseline({ items: [item('home')] });
  g.window.__nativeNavActions.open('judging');
  assert.deepEqual(opened, []);
  publish();
  await tick();
  assert.deepEqual(opened, ['judging']);
  publish();
  await tick();
  assert.deepEqual(opened, ['judging'], 'only once');

  // A touch by the person wins over the waiting destination.
  n.publishNativeNav(null);
  g.window.__nativeNavActions.open('judging');
  listeners.pointerdown();
  publish();
  await tick();
  assert.deepEqual(opened, ['judging']);

  // A later destination that is listed replaces it.
  n.publishNativeNav(null);
  g.window.__nativeNavActions.open('judging');
  g.window.__nativeNavActions.open('home');
  publish();
  await tick();
  assert.deepEqual(opened, ['judging']);
  n.publishNativeNav(null);
  n.setNativeNavBaseline(null);
});
