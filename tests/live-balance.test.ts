import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BALANCE_MAX_TILT, balanceLabel, balanceTilt } from '../src/lib/live-balance';

test('the balance is level with no deduction and when the tally is hidden', () => {
  assert.equal(balanceTilt(0, 100), 0);
  assert.equal(balanceTilt(12, 100, false), 0, 'blind judging reveals nothing');
  assert.equal(balanceLabel(12, 100, false), 'الميزان — الحصيلة مخفية في هذه المسابقة');
  assert.equal(balanceLabel(0, 100), 'الميزان متّزن — لا خصم');
});

test('the tilt grows with the deduction, is felt early and is capped', () => {
  const small = balanceTilt(1, 100), mid = balanceTilt(6, 100), big = balanceTilt(40, 100);
  assert.ok(small > 0 && small < mid && mid < big);
  assert.ok(small >= 2, 'the first mark is visible');
  assert.equal(big, BALANCE_MAX_TILT);
  assert.equal(balanceTilt(1000, 100), BALANCE_MAX_TILT, 'never flips');
  assert.equal(balanceTilt(-5, 100), 0);
  assert.equal(balanceTilt(5, 0), balanceTilt(5, 100), 'an unknown full score falls back to 100');
});

test('the judge panel draws the balance and motion respects reduce-motion', () => {
  const judge = fs.readFileSync('src/components/judge/JudgeOS.tsx', 'utf8');
  assert.match(judge, /<LiveBalance deductions=\{deductions\}/);
  assert.match(judge, /visible=\{showRunningScore\}\/>/);
  const css = fs.readFileSync('src/index.css', 'utf8');
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{\s*html:not\(\[data-mizan-motion="reduced"\]\) \.mizan-live-balance/);
});
