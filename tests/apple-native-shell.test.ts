import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isAppleIOSShell, isAppleMacShell, isAppleNativeShell } from '../src/lib/appleNativeShell';

const g = globalThis as any;
const withWindow = (win: any, fn: () => void) => {
  const had = 'window' in g; const prev = g.window;
  g.window = win;
  try { fn(); } finally { if (had) g.window = prev; else delete g.window; }
};

test('isAppleNativeShell is false without a window (SSR/tests)', () => {
  assert.equal(isAppleNativeShell(), false);
});

test('isAppleNativeShell is false on the website and on Android', () => {
  withWindow({}, () => assert.equal(isAppleNativeShell(), false));
  withWindow({ Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' } }, () => assert.equal(isAppleNativeShell(), false));
  withWindow({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } }, () => assert.equal(isAppleNativeShell(), false));
});

test('isAppleNativeShell is true only for native iOS', () => {
  withWindow({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' } }, () => assert.equal(isAppleNativeShell(), true));
});

test('the Mac app is an Apple shell only with BOTH its flag and its message handler', () => {
  const handler = { webkit: { messageHandlers: { nativeShell: { postMessage() {} } } } };
  withWindow({ __mizanMacShell: true, ...handler }, () => {
    assert.equal(isAppleMacShell(), true);
    assert.equal(isAppleIOSShell(), false);
    assert.equal(isAppleNativeShell(), true);
  });
  // a browser page that defines the flag, or Safari's own webkit object, is still the website
  withWindow({ __mizanMacShell: true }, () => assert.equal(isAppleNativeShell(), false));
  withWindow({ __mizanMacShell: true, webkit: { messageHandlers: {} } }, () => assert.equal(isAppleNativeShell(), false));
  withWindow({ ...handler }, () => assert.equal(isAppleNativeShell(), false));
  withWindow({ __mizanMacShell: 'true', ...handler }, () => assert.equal(isAppleNativeShell(), false));
});

test('the Mac app sets the same flag the page reads, before any page script', () => {
  const swift = fs.readFileSync('apple/macos/MacWeb.swift', 'utf8');
  assert.match(swift, /window\.__mizanMacShell = true/);
  assert.match(swift, /injectionTime: \.atDocumentStart/);
  assert.match(swift, /name: MacWeb\.shellHandler/);
  assert.match(swift, /static let shellHandler = "nativeShell"/);
});

test('the Mac theme bridge speaks the page\'s own theme contract (key, attribute, event)', () => {
  const swift = fs.readFileSync('apple/macos/MacWeb.swift', 'utf8');
  const theme = fs.readFileSync('src/lib/mihrab-theme.ts', 'utf8');
  assert.match(theme, /const KEY = 'mizan\.theme';/);
  assert.match(theme, /const EVENT = 'mizan:theme';/);
  assert.match(theme, /setAttribute\('data-mizan-theme', 'mihrab'\)/);
  for (const token of ["'mizan.theme'", "'mizan:theme'", "'data-mizan-theme'", "'mihrab'"]) assert.ok(swift.includes(token), `MacWeb.swift mentions ${token}`);
});

test('marketing page demo entry is a plain /demo link (web and iOS shell alike), with no price or purchase UI', () => {
  const src = fs.readFileSync('src/components/marketing/MarketingSite.tsx', 'utf8');
  assert.match(src, /const DEMO_HREF = '\/demo';/);
  assert.equal((src.match(/href="\/demo"/g) || []).length, 0, 'literal hrefs go through DEMO_HREF');
  assert.match(src, /جرّب العرض التجريبي/);
  // the iOS build must never gain a price/purchase surface through the marketing page
  assert.doesNotMatch(src, /(\bSAR\b|\bUSD\b|\$\s?\d|StoreKit|اشترِ|اشتر الآن|الأسعار)/);
});
