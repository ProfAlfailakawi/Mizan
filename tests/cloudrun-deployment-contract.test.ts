import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read=(path:string)=>fs.readFileSync(path,'utf8');

test('production deployment is repository-owned, manual-only and gated by green main CI',()=>{
  const deploy=read('.github/workflows/deploy-cloud-run.yml');
  const ci=read('.github/workflows/ci.yml');

  // النشر يدويٌّ فقط (كلُّ بناءٍ مدفوع): لا يُشغَّل مع كل دفعة ولا بعد كل CI.
  assert.match(deploy,/^on:\s*\n\s+workflow_dispatch:/m);
  assert.doesNotMatch(deploy,/workflow_run:/);
  assert.doesNotMatch(deploy,/^\s+push:/m);
  // والحارس باقٍ: main وحده، ولا commit لم يجتز CI على push.
  assert.match(deploy,/if: github\.ref == 'refs\/heads\/main'/);
  assert.match(deploy,/ref:\s*refs\/heads\/main/);
  assert.doesNotMatch(deploy,/ref:\s*\$\{\{\s*steps\.source\.outputs\.sha\s*\}\}/);
  assert.match(deploy,/checked_sha="\$\(git rev-parse HEAD\)"/);
  assert.match(deploy,/actions\/workflows\/ci\.yml\/runs\?head_sha=\$\{checked_sha\}&event=push&status=success/);
  assert.match(deploy,/if \[\[ "\$\{green:-0\}" -lt 1 \]\]; then/);
  assert.match(deploy,/actions:\s*read/);
  assert.match(deploy,/id-token:\s*write/);
  assert.match(deploy,/google-github-actions\/auth@v3/);
  assert.match(deploy,/google-github-actions\/setup-gcloud@v3/);
  assert.match(deploy,/gcloud builds submit/);
  assert.match(deploy,/--config=cloudbuild\.yaml/);
  /*
   * حساب البناء يُمرَّر باسم المورد كاملًا.
   *
   * `builds submit --service-account` يريد `projects/<PROJECT>/serviceAccounts/<EMAIL>`،
   * والبريد وحده يُردّ بـ INVALID_ARGUMENT بعد رفع المصدر مباشرةً — فلا يُنشأ بناءٌ أصلًا،
   * ويبدو في GitHub كأن البناء فشل. وكان هذا الاختبار يثبّت الصيغة المكسورة نفسها.
   */
  assert.match(deploy,/--service-account="projects\/\$GCP_PROJECT_ID\/serviceAccounts\/\$GCP_BUILD_SERVICE_ACCOUNT"/);
  assert.doesNotMatch(deploy,/--service-account="\$GCP_BUILD_SERVICE_ACCOUNT"/,
    'the bare email is rejected by the Cloud Build API');
  /* والخطوة التي تتحقق من وجوده تريد البريد لا اسم المورد، فالصيغتان تتعايشان عمدًا. */
  assert.match(deploy,/gcloud iam service-accounts describe "\$GCP_BUILD_SERVICE_ACCOUNT"/);
  assert.match(deploy,/COMMIT_SHA=\$VERIFIED_SHA/);
  assert.match(deploy,/GCP_WORKLOAD_IDENTITY_PROVIDER/);
  assert.match(deploy,/GCP_DEPLOY_SERVICE_ACCOUNT/);
  assert.match(deploy,/mizan-cloud-build@mizan-f2ce3\.iam\.gserviceaccount\.com/);
  assert.match(deploy,/mizan-git-sha/);
  assert.match(deploy,/\/api\/health/);

  // A green TypeScript/Vite build is not enough: CI must build the exact Docker contract Cloud Run uses.
  assert.match(ci,/docker build --tag "mizan-ci:\$\{GITHUB_SHA\}" \./);
});

test('cloudbuild deploys a traceable single-writer production revision',()=>{
  const cloudbuild=read('cloudbuild.yaml');

  assert.match(cloudbuild,/cloud-run-source-deploy\/mizan:\$COMMIT_SHA/);
  assert.match(cloudbuild,/'run'\s*,?\n\s*- 'deploy'/);
  assert.match(cloudbuild,/- 'mizan'/);
  assert.match(cloudbuild,/- '--region'\s*\n\s*- 'me-central1'/);
  assert.match(cloudbuild,/- '--max-instances'\s*\n\s*- '1'/);
  assert.match(cloudbuild,/- '--update-labels'\s*\n\s*- 'mizan-git-sha=\$COMMIT_SHA'/);
  assert.match(cloudbuild,/firebase-tools@15\.30\.0 deploy --only firestore:rules/);
  assert.match(cloudbuild,/R2_ACCESS_KEY_ID=R2_ACCESS_KEY_ID:latest/);
  assert.match(cloudbuild,/R2_SECRET_ACCESS_KEY=R2_SECRET_ACCESS_KEY:latest/);
});

test('the public frontend build stamp identifies the deployed commit',()=>{
  const dockerfile=read('Dockerfile');
  const cloudbuild=read('cloudbuild.yaml');
  const deploy=read('.github/workflows/deploy-cloud-run.yml');
  assert.match(dockerfile,/ARG BUILD_SHA/);
  assert.match(dockerfile,/BUILD_SHA=\$BUILD_SHA/);
  assert.match(cloudbuild,/'BUILD_SHA=\$COMMIT_SHA'/);
  assert.match(deploy,/https:\/\/mizan-quran\.web\.app\/api\/version/);
  assert.match(deploy,/EXPECTED_SHA: \$\{\{ steps\.source\.outputs\.sha \}\}/);
});

test('engine binding preserves the built image and verifies the active revision',()=>{
  const cloudbuild=read('cloudbuild.yaml');
  const deploy=read('.github/workflows/deploy-cloud-run.yml');
  const binding=cloudbuild.split("id: bind-engines")[1].split('# تنظيفُ الصور')[0];
  assert.match(binding,/--image "me-central1-docker\.pkg\.dev\/\$PROJECT_ID\/cloud-run-source-deploy\/mizan:\$COMMIT_SHA"/);
  assert.match(binding,/--update-labels "mizan-git-sha=\$COMMIT_SHA"/);
  assert.match(deploy,/gcloud run revisions describe "\$ready_revision"/);
  assert.match(deploy,/\.status\.imageDigest/);
  assert.match(deploy,/\.results\.images/);
  assert.match(deploy,/revision_digest" != "\$build_digest/);
});

test('traffic promotion requires the latest ready revision and matching build provenance',()=>{
  const promote=read('scripts/promote-cloud-run-revision.sh');
  const build=read('cloudbuild-promote.yaml');
  const deploy=read('.github/workflows/deploy-cloud-run.yml');
  assert.match(promote,/latestCreatedRevisionName/);
  assert.match(promote,/mizan-git-sha/);
  assert.match(promote,/revision_digest" == "\$build_digest/);
  assert.match(promote,/gcloud builds submit --no-source --config=cloudbuild-promote\.yaml/);
  assert.match(promote,/GCP_BUILD_SERVICE_ACCOUNT/);
  assert.match(build,/update-traffic[\s\S]*--to-revisions/);
  assert.match(build,/route\(previous\)/);
  assert.match(build,/Service revision or traffic changed/);
  assert.match(deploy,/git merge-base --is-ancestor "\$PROMOTE_SHA" HEAD/);
  assert.match(deploy,/bash scripts\/promote-cloud-run-revision\.sh/);
});



test('bootstrap uses keyless GitHub OIDC, immutable identity claims, and a dedicated Cloud Build identity',()=>{
  const bootstrap=read('scripts/setup-github-cloudrun-wif.sh');

  assert.match(bootstrap,/token\.actions\.githubusercontent\.com/);
  assert.match(bootstrap,/workload-identity-pools providers/);
  assert.match(bootstrap,/assertion\.repository_id/);
  assert.match(bootstrap,/assertion\.repository_owner_id/);
  assert.match(bootstrap,/attribute\.repository_id\/\$\{REPOSITORY_ID\}/);
  assert.match(bootstrap,/assertion\.ref=='refs\/heads\/main'/);
  assert.match(bootstrap,/BUILD_SA_NAME="\$\{BUILD_SA_NAME:-mizan-cloud-build\}"/);
  assert.match(bootstrap,/Dedicated Cloud Build service account/);
  assert.match(bootstrap,/member="serviceAccount:\$\{DEPLOY_SA_EMAIL\}"[\s\S]{0,200}roles\/iam\.serviceAccountUser/);
  assert.match(bootstrap,/roles\/firebaserules\.admin/);
  assert.match(bootstrap,/roles\/run\.admin/);
  assert.match(bootstrap,/roles\/artifactregistry\.writer/);
  assert.match(bootstrap,/roles\/iam\.serviceAccountUser/);
  assert.doesNotMatch(bootstrap,/gcloud builds get-default-service-account/);
  assert.doesNotMatch(bootstrap,/gcloud iam service-accounts keys create/);
  assert.doesNotMatch(bootstrap,/credentials_json/);
  assert.doesNotMatch(bootstrap,/serviceAccount:.*@cloudbuild\.gserviceaccount\.com[\s\S]{0,160}roles\/secretmanager\.secretAccessor/);
});

test('deployment documentation no longer claims production is not deployed',()=>{
  const doc=read('DEPLOYMENT.md');
  assert.doesNotMatch(doc,/current package is not deployed/i);
  assert.match(doc,/setup-github-cloudrun-wif\.sh/);
  assert.match(doc,/deploy-cloud-run\.yml/);
});
