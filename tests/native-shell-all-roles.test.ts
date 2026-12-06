/*
 * القشرة الأصلية (NativeShell.swift) لكل دور: كانت تُنشر لمدير المسابقة وحده.
 * هنا: (١) تركيب الوجهات (الشاشة تعلو الدور، والسطح الغامر يُخلي القشرة، والحساب والبحث من
 * الترويسة يُقرآن لحظة الضغط)، (٢) كل دور يوجّهه App.tsx له وجهة أو سببٌ مكتوب لغيابها.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const g = globalThis as any;
const fresh = async () => {
  g.window = { dispatchEvent() { return true; } };
  g.Event = class { constructor(public type: string) {} };
  return await import('../src/native/nativeNav');
};
const item = (id: string) => ({ id, label: id, symbol: 'circle', tab: true });

test('الوجهة الافتراضية للدور تظهر حين لا تنشر الشاشة شيئًا، وتعلوها الشاشة', async () => {
  const n = await fresh();
  n.setNativeNavBaseline({ items: [item('home')], active: 'home' });
  assert.deepEqual(g.window.__nativeNav.items.map((i: any) => i.id), ['home']);
  const opened: string[] = [];
  n.publishNativeNav({ items: [item('a'), item('b')], active: 'a' }, { open: id => opened.push(id) });
  assert.deepEqual(g.window.__nativeNav.items.map((i: any) => i.id), ['a', 'b']);
  g.window.__nativeNavActions.open('b');
  assert.deepEqual(opened, ['b']);
  n.publishNativeNav(null);
  assert.deepEqual(g.window.__nativeNav.items.map((i: any) => i.id), ['home']);
  n.setNativeNavBaseline(null);
  assert.deepEqual(g.window.__nativeNav.items, []);
  assert.equal(g.window.__nativeNav.search, false);
});

test('سطح العرض الغامر (قاعة، حفل) يُخلي القشرة ثم تعود', async () => {
  const n = await fresh();
  n.setNativeNavBaseline({ items: [item('home')], active: 'home' });
  n.setNativeImmersive('venue', true);
  assert.deepEqual(g.window.__nativeNav.items, []);
  n.setNativeImmersive('venue', false);
  assert.equal(g.window.__nativeNav.items.length, 1);
});

test('الحساب والبحث يُقرآن من الترويسة لحظة الضغط حتى لو سبقتها الشاشة', async () => {
  const n = await fresh();
  n.publishNativeNav({ items: [item('a')], active: 'a' }, { open: () => {} });
  assert.equal(g.window.__nativeNav.search, false);
  const calls: string[] = [];
  const off = n.registerNativeBase({ account: () => calls.push('account'), search: () => calls.push('search') });
  assert.equal(g.window.__nativeNav.search, true);
  g.window.__nativeNavActions.account();
  g.window.__nativeNavActions.search();
  assert.deepEqual(calls, ['account', 'search']);
  off();
  g.window.__nativeNavActions.account();
  assert.deepEqual(calls, ['account', 'search']);
});

test('كل دور يوجّهه App.tsx له وجهة أصلية، إلا مشغّل البثّ والدور المجهول', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  const routed = [...app.matchAll(/case '([a-z_]+)':/g)].map(m => m[1]);
  const baseline = fs.readFileSync('src/native/RoleBaseline.tsx', 'utf8');
  const bare = new Set(['broadcast_operator']);
  assert.ok(routed.length >= 15, 'roleView routes every role');
  for (const role of routed) {
    if (bare.has(role)) { assert.doesNotMatch(baseline, new RegExp(`\\b${role}:`)); continue; }
    assert.match(baseline, new RegExp(`\\b${role}:`), `role ${role} has a native home`);
  }
  assert.match(app, /!isBroadcast&&<RoleBaseline/);
});

test('أسطح القاعة التي تُفتح فوق الشاشة تُخلي القشرة', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /<NativeImmersive on id="venue-surface"\/>/);
});
