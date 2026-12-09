#!/usr/bin/env node
/*
 * فحصٌ حيّ: هل تقبل Firebase Auth (Identity Toolkit) مفتاحَ الويب الذي يُبنى به الموقع؟
 * يقرأ المفتاح من cloudbuild.yaml (مصدر البناء المنشور) ويطلب إعداد المشروع بمُحيل الموقع الحيّ.
 * لا يكتب شيئًا ولا يطبع المفتاح. 403 هنا يعني أن الدخول معطّل في الإنتاج.
 * الاستعمال: node scripts/smoke-firebase-auth-key.mjs [https://mizan-quran.web.app]
 */
import fs from 'node:fs';

const origin = (process.argv[2] || 'https://mizan-quran.web.app').replace(/\/$/, '');
const cb = fs.readFileSync(new URL('../cloudbuild.yaml', import.meta.url), 'utf8');
const key = /_VITE_FIREBASE_API_KEY:\s*'([^']+)'/.exec(cb)?.[1];
const project = /_VITE_FIREBASE_PROJECT_ID:\s*'([^']+)'/.exec(cb)?.[1];
if (!key || !project) { console.error('cloudbuild.yaml: Firebase key or project missing'); process.exit(2); }
const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(key)}`, { headers: { Referer: `${origin}/` } });
const body = await res.json().catch(() => ({}));
const host = new URL(origin).host;
if (!res.ok) { console.error(`✗ Identity Toolkit refused the build key (${key.slice(0, 10)}…): HTTP ${res.status} ${body?.error?.status || ''}`); process.exit(1); }
if (!(body.authorizedDomains || []).includes(host)) { console.error(`✗ ${host} is not an authorized Firebase Auth domain of ${project}`); process.exit(1); }
console.log(`✓ Firebase Auth accepts the build key (${key.slice(0, 10)}…) for ${project}; ${host} is authorized.`);
