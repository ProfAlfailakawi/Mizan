import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { withoutCommercialTabs } from '../src/lib/appleCommercialHidden';

test('inside the Apple shell no plan, price, wallet, subscription or payment tab is offered', () => {
  const tabs = [{ id: 'overview' }, { id: 'plans' }, { id: 'commercial' }, { id: 'billing' }, { id: 'subscription' }, { id: 'payments' }, { id: 'usage' }, { id: 'orgs' }];
  assert.deepEqual(withoutCommercialTabs(tabs, true).map(t => t.id), ['overview', 'usage', 'orgs']);
  assert.equal(withoutCommercialTabs(tabs, false).length, tabs.length, 'the website keeps every tab');
});

test('the commercial panels render nothing in the Apple shell and the judge surface has no device speech', () => {
  const panels = fs.readFileSync('src/components/admin/CommercialPanels.tsx', 'utf8');
  assert.match(panels, /OperatorCommercialPanel: React\.FC = \(\) => isAppleNativeShell\(\) \? null/);
  assert.match(panels, /PlatformCommercialPanel: React\.FC = \(\) => isAppleNativeShell\(\) \? null/);
  const judge = fs.readFileSync('src/components/judge/JudgeOS.tsx', 'utf8');
  assert.doesNotMatch(judge, /speechSynthesis|SpeechSynthesisUtterance/);
});

test('the Apple shell never plays the spoken passage cue', () => {
  const judge = fs.readFileSync('src/components/judge/JudgeOS.tsx', 'utf8');
  assert.match(judge, /!transition\.enabled\|\|isAppleNativeShell\(\)/);
});
