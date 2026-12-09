/**
 * مفتاح Firebase للويب يُكتب في أربعة مواضع: بدائل cloudbuild.yaml (ومنها يُبنى ما يُنشر)، ووسيط Dockerfile،
 * وافتراض vite.config.ts، واستثناء source-audit. افترقت مرّةً فبُني الموقع بمفتاحٍ ترفضه Identity Toolkit (403)
 * فتعطّل الدخول كلُّه. هنا تُقرأ المواضع الأربعة ويُشترط أن تتطابق، وأن يوافق المشروعُ ونطاقُ المصادقة.
 * والفحص الحيّ للمفتاح عند Google في scripts/smoke-firebase-auth-key.mjs (يحتاج شبكة، فليس هنا).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const one = (text: string, re: RegExp, where: string) => {
  const m = re.exec(text);
  assert.ok(m, `${where}: value not found`);
  return m![1];
};

test('the Firebase web key, project and auth domain are the same everywhere a build reads them', () => {
  const cb = read('cloudbuild.yaml');
  const docker = read('Dockerfile');
  const vite = read('vite.config.ts');
  const audit = read('scripts/source-audit.mjs');
  const key = one(cb, /_VITE_FIREBASE_API_KEY:\s*'([^']+)'/, 'cloudbuild.yaml');
  assert.match(key, /^AIza[0-9A-Za-z_-]{35}$/);
  assert.equal(one(docker, /ARG VITE_FIREBASE_API_KEY="([^"]+)"/, 'Dockerfile'), key);
  assert.equal(one(vite, /VITE_FIREBASE_API_KEY:\s*'([^']+)'/, 'vite.config.ts'), key);
  assert.equal(one(audit, /PUBLIC_FIREBASE_WEB_KEY='([^']+)'/, 'source-audit.mjs'), key);
  const project = one(cb, /_VITE_FIREBASE_PROJECT_ID:\s*'([^']+)'/, 'cloudbuild.yaml');
  assert.equal(one(vite, /VITE_FIREBASE_PROJECT_ID:\s*'([^']+)'/, 'vite.config.ts'), project);
  assert.equal(one(docker, /ARG VITE_FIREBASE_PROJECT_ID="([^"]+)"/, 'Dockerfile'), project);
  const authDomain = one(cb, /_VITE_FIREBASE_AUTH_DOMAIN:\s*'([^']+)'/, 'cloudbuild.yaml');
  assert.equal(authDomain, `${project}.firebaseapp.com`);
  assert.equal(one(vite, /VITE_FIREBASE_AUTH_DOMAIN:\s*'([^']+)'/, 'vite.config.ts'), authDomain);
});
