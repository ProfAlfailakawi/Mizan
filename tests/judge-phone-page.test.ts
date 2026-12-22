import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JUDGE_PHONE_QUERY, lineScrollDelta } from '../src/lib/judge-phone-page';

/*
 * صفحةُ المصحف في قمرة المحكّم على الهاتف: بعرض الشاشة، ولوحةُ التسجيل ثابتةٌ تحتها.
 */
const css = fs.readFileSync('src/index.css', 'utf8');
const surface = fs.readFileSync('src/components/judge/OfficialMushafSurface.tsx', 'utf8');

test('the paper scrolls to the passage line only when it is out of view', () => {
  const page = { pageTop: 100, pageHeight: 600, lineCount: 15, viewTop: 100, viewBottom: 430 };
  assert.equal(lineScrollDelta({ ...page, line: 1 }), 0, 'the first line is already in view');
  const low = lineScrollDelta({ ...page, line: 14 });
  assert.ok(low > 0, 'a passage low on the page needs a scroll');
  const step = (600 * 0.83) / 15;
  const lineTop = 100 + 600 * 0.085 + 13 * step - low;
  assert.ok(lineTop >= page.viewTop && lineTop + step <= page.viewBottom, 'the line lands inside the view');
  assert.ok(lineScrollDelta({ ...page, pageTop: -400, line: 2 }) < 0, 'a page scrolled past comes back');
});

test('an unmeasured page or a line outside the page never moves the paper wildly', () => {
  assert.equal(lineScrollDelta({ pageTop: 0, pageHeight: 0, line: 3, lineCount: 15, viewTop: 0, viewBottom: 300 }), 0);
  const at = (line: number) => lineScrollDelta({ pageTop: 0, pageHeight: 600, line, lineCount: 15, viewTop: 0, viewBottom: 300 });
  assert.equal(at(99), at(15));
  assert.equal(at(-4), at(1));
});

test('the full-width page and the scrolling paper share the same limits, one page per row', () => {
  assert.equal(JUDGE_PHONE_QUERY, '(max-width: 599.98px), (max-width: 1023px) and (max-height: 720px)');
  assert.ok(css.includes(`@media ${JUDGE_PHONE_QUERY.replaceAll(': ', ':')}{\n  .mizan-judge-paper:has([data-phone-pages]){ overflow-y:auto`));
  assert.match(surface, /mq\.matches&&!html\.hasAttribute\('data-duo-stand'\)/, 'the stand posture keeps the whole page');
  assert.match(css, /\[data-phone-pages\] :is\(figure, figure > div\.relative, \.mizan-mushaf-page\)\{ max-height:none !important \}/, 'the picture fills its frame, so the passage mark stays on its lines');
  assert.match(surface, /loadedLoci\.length>1&&!phonePages\?/);
});

test('the guardian screens say what a guardian can see and do', () => {
  const portal = fs.readFileSync('src/components/admin/RolePortals.tsx', 'utf8');
  const access = fs.readFileSync('src/components/public/JourneyAccess.tsx', 'utf8');
  assert.match(portal, /ترى هنا حالة ابنك وموعده، وتسجّل موافقتك على مشاركته، وتنسخ رابط متابعته\. لا تُغيَّر من هنا بياناته ولا درجته\./);
  assert.match(access, /audience === 'guardian' \? pl\('ترى هنا خطوة ابنك وموعده ومكانه ورقم دوره/);
});
