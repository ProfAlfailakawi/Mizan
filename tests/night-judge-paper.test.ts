import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/*
 * ورقة المحكّم تبقى فاتحةً في الليل، فلا يجوز أن تصلها رموز الليل الفاتحة.
 */
const wave = fs.readFileSync('src/visual-wave.css', 'utf8');
const css = fs.readFileSync('src/index.css', 'utf8');
const dock = fs.readFileSync('src/dock-motion.css', 'utf8');

const lum = (hex: string) => {
  const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const block = (src: string, selector: string) => {
  const at = src.indexOf(`${selector}{`);
  assert.ok(at >= 0, `missing rule: ${selector}`);
  return src.slice(at, src.indexOf('}', at));
};
const token = (rule: string, name: string) => {
  const hit = rule.match(new RegExp(`${name}:(#[0-9a-f]{6})`));
  assert.ok(hit, `missing ${name}`);
  return hit![1];
};

const paper = token(css.slice(css.indexOf('.mizan-judge-os{')), '--jc-paper');
const night = block(wave, 'html[data-mizan-theme="mihrab"] .mizan-judge-page');

test('text and buttons on the judge paper stay readable at night', () => {
  for (const name of ['--muted', '--danger']) assert.ok(contrast(token(block(css, '\n.mizan-judge-page'), name), paper) >= 4.5, `${name} on the paper`);
  for (const name of ['--ink', '--brass-text']) assert.ok(contrast(token(night, name), paper) >= 4.5, `${name} on the paper`);
  assert.match(night, /--dna-accent:var\(--emerald\)/, 'the step marks take their day colour');
  const button = block(wave, 'html[data-mizan-theme="mihrab"] .mizan-judge-page .mizan-btn-outline');
  assert.match(button, /background:var\(--surface\)/);
  assert.ok(contrast(button.match(/; color:(#[0-9a-f]{6})/)![1], token(night, '--surface')) >= 4.5, 'the second button');
});

test('the arrival number is readable at night', () => {
  assert.ok(contrast(block(wave, 'html[data-mizan-theme="mihrab"] .mizan-code').match(/color:(#[0-9a-f]{6})/)![1], '#16241f') >= 4.5);
});

test('every section in the phone tab bar shows its name', () => {
  assert.doesNotMatch(dock, /mz-el-mnav button:not\(\[aria-current="page"\]\):not\(\[aria-expanded="true"\]\) > span/);
});

test('the ceremony screen speaks to its audience, and a judge starts a session from one button', () => {
  const ceremony = fs.readFileSync('src/components/public/CeremonyView.tsx', 'utf8');
  assert.doesNotMatch(ceremony, /مفتاح متصفح|إدارة مفاتيح خارجية حتى|Browser-key/);
  const judge = fs.readFileSync('src/components/judge/JudgeOS.tsx', 'utf8');
  const waiting = judge.slice(judge.indexOf('if(!participant) return'), judge.indexOf('قمرة المحكّم.'));
  assert.equal((waiting.match(/callParticipant\(/g) ?? []).length, 1);
});
