/*
 * «حسابٌ واحد»: ربط حساب أبل أو قوقل بحساب ميزان القائم، والدخول به (server/identity-links.ts).
 * مزوّدٌ مزيَّف بمفاتيح محلية، وسجل هويات حقيقي في مجلد مؤقت، ولا Firebase حقيقي.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { ALL_GOVERNANCE_ROLES, IdentityGovernanceRepository } from '../server/identity-governance';
import {
  FileIdentityStore,
  IDENTITY_ROUTES,
  providersFromEnv,
  registerIdentityLinkRoutes,
  revokeIdentityLinks,
  pkceChallenge,
  subjectHash,
  type IdentityAccount,
  type IdentityDeps,
  type ProviderSet,
} from '../server/identity-links';
import { firebaseUserSecurity, mintFirebaseSignInToken, roleClaimsOf } from '../server/firebase-claims';
import { forgetLinkedProvider, identitySurface, loginButtonProviders, readLinkedProviders, rememberLinkedProvider, syncLinkedProviders, writeLinkedProviders } from '../src/lib/linked-sign-in-client';
import { IDENTITY_BIND_STORAGE_KEY, IDENTITY_TICKET_STORAGE_KEY, LINKED_PROVIDERS_STORAGE_KEY, LINKABLE_ROLES, identityMessage, rolesMayLink } from '../shared/linked-sign-in';

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
const GOOGLE_ID = '123456789012-abcdefghijklmnop.apps.googleusercontent.com';
const APPLE_ID = 'com.dralfailakawi.mizan.web';
const ADMIN_EMAIL = 'admin@example.test';

type Harness = {
  base: string;
  governance: IdentityGovernanceRepository;
  store: FileIdentityStore;
  minted: string[];
  audits: { uid?: string | null; action: string; outcome: string }[];
  security: Map<string, { disabled: boolean; mfaEnrolled: boolean; tokensValidAfterMs: number; claimRoles?: string[]; privilegedClaim?: boolean }>;
  sign(claims: Record<string, unknown>, opts?: { key?: 'good' | 'other'; alg?: string }): Promise<string>;
  clock: { now: number };
  close(): Promise<void>;
  dir: string;
};

async function harness(overrides: Partial<IdentityDeps> = {}): Promise<Harness> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mizan-idlinks-'));
  const governance = new IdentityGovernanceRepository(dir);
  const store = new FileIdentityStore(dir);
  const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
  const other = await generateKeyPair('RS256', { extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  const keys = createLocalJWKSet({ keys: [jwk] });
  const providers: ProviderSet = {
    google: { ...providersFromEnv({ IDENTITY_GOOGLE_CLIENT_ID: GOOGLE_ID }).google!, keys },
    apple: { ...providersFromEnv({ IDENTITY_APPLE_SERVICES_ID: APPLE_ID }).apple!, keys },
  };
  const clock = { now: Date.now() };
  const minted: string[] = [];
  const audits: Harness['audits'] = [];
  const security = new Map<string, { disabled: boolean; mfaEnrolled: boolean; tokensValidAfterMs: number; claimRoles?: string[]; privilegedClaim?: boolean }>();
  /* كما في server.ts: منحُ دورٍ غير عام يُسقط روابط الحساب. */
  governance.onPrivilegedGrant = uid => { revokeIdentityLinks(store, uid, clock.now); };
  const app = express();
  app.use(express.json());
  registerIdentityLinkRoutes(app, {
    store,
    production: false,
    providers,
    now: () => clock.now,
    limits: { complete: 10_000, signinStart: 10_000, linkStart: 10_000, linkConfirm: 10_000, redeemFailures: 10_000, links: 10_000, unlink: 10_000, appStart: 10_000 },
    /* «جلسة Firebase» مزيّفة: Bearer test:<uid>:<authTimeMs>[:mfa] */
    async sessionOf(req) {
      const m = /^Bearer test:([^:]+):(\d+)(:mfa)?$/.exec(String(req.headers.authorization || ''));
      return m ? { uid: m[1], authTimeMs: Number(m[2]), secondFactor: !!m[3] } : null;
    },
    async findAccount(uid): Promise<IdentityAccount | null> {
      const profile = governance.linkingProfile(uid);
      if (!profile) return null;
      const sec = security.get(uid) || { disabled: false, mfaEnrolled: false, tokensValidAfterMs: 0 };
      const linkable = rolesMayLink(profile.roles) && !sec.privilegedClaim && (sec.claimRoles || []).every(r => rolesMayLink([r]));
      return { uid, name: profile.displayName, active: profile.active && !sec.disabled, linkable, mfaEnrolled: sec.mfaEnrolled, credentialsChangedAtMs: sec.tokensValidAfterMs };
    },
    async mintSignInToken(uid) { minted.push(uid); return `custom-token-${uid}`; },
    audit(entry) { audits.push({ uid: entry.uid, action: entry.action, outcome: entry.outcome }); if (entry.uid) governance.appendIdentityLinkAudit(entry.uid, `IDENTITY_LINK_${entry.action}`, `${entry.provider}: ${entry.outcome}`); },
    ...overrides,
  });
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  const sign = async (claims: Record<string, unknown>, opts: { key?: 'good' | 'other'; alg?: string } = {}) => {
    const iat = Math.floor(clock.now / 1000);
    return new SignJWT({ ...claims }).setProtectedHeader({ alg: opts.alg || 'RS256', kid: 'k1' }).setIssuedAt(iat).setExpirationTime(iat + 600)
      .sign(opts.key === 'other' ? other.privateKey : privateKey);
  };
  return { base, governance, store, minted, audits, security, sign, clock, dir, close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dir, { recursive: true, force: true }); } };
}

const orgAdmin = { uid: 'org-admin-1', email: ADMIN_EMAIL, role: 'org_admin' as const, organizationId: 'org-1' };
/** حسابٌ يُنشأ كما اليوم: دعوةٌ من مدير الجهة ثم تفعيلٌ بالبريد المدعو. */
function provision(h: Harness, uid: string, email: string, role: 'participant' | 'ops_manager' | 'judge' | 'head_judge' | 'comp_admin' = 'participant') {
  /* الدعوة لا تُصدر دورًا عامًا (participant/guardian)؛ فالحساب العام يُكتب في السجل كما يكون عليه. */
  const inv = h.governance.createInvitation(orgAdmin, { email, displayName: `User ${uid}`, requestedRole: role === 'participant' ? 'ops_manager' : role, competitionId: 'comp-a', reason: 'Assign staff for comp A' });
  /* حسابٌ عام لم يحمل دورًا غير عام قط: لا يمرّ بإسقاط الروابط الذي يتبع منح دورٍ غير عام. */
  const listener = h.governance.onPrivilegedGrant;
  if (role === 'participant') h.governance.onPrivilegedGrant = null;
  try { h.governance.activate({ uid, email }, inv.activationToken); } finally { h.governance.onPrivilegedGrant = listener; }
  if (role === 'participant') setRegistryRole(h, uid, 'participant');
}
/** يكتب دور الحساب في ملف السجل مباشرةً (يحاكي حسابًا عامًا، أو سحب دورٍ لاحقًا). */
function setRegistryRole(h: Harness, uid: string, role: string) {
  const file = path.join(h.dir, 'identity-governance.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ids = new Set(state.accounts.filter((a: any) => a.uid === uid).map((a: any) => a.id));
  for (const g of state.grants) if (ids.has(g.accountId)) g.role = role;
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
  const later = new Date(Date.now() + 5000); fs.utimesSync(file, later, later);
}

async function post(h: Harness, p: string, body: unknown, auth?: string) {
  const r = await fetch(`${h.base}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) as any };
}
const fresh = (h: Harness, uid: string) => `Bearer test:${uid}:${h.clock.now - 1000}`;

/** يمرّ بتدفّق المزوّد كاملًا ويرجع ردّ /complete. */
async function runFlow(h: Harness, kind: 'signin' | 'link', provider: 'google' | 'apple', sub: string, opts: { auth?: string; email?: string; tamper?: (c: Record<string, unknown>) => void; key?: 'good' | 'other'; bind?: string } = {}) {
  const start = await post(h, `/api/auth/identity/${kind}/start`, { provider }, opts.auth);
  if (start.status !== 200) return { start, complete: null as any };
  const url = new URL(start.body.url);
  const claims: Record<string, unknown> = {
    iss: provider === 'google' ? 'https://accounts.google.com' : 'https://appleid.apple.com',
    aud: provider === 'google' ? GOOGLE_ID : APPLE_ID,
    sub, nonce: url.searchParams.get('nonce'),
    ...(opts.email ? { email: opts.email, email_verified: true } : {}),
  };
  opts.tamper?.(claims);
  const idToken = await h.sign(claims, { key: opts.key });
  const complete = await post(h, `/api/auth/identity/${provider}/complete`, { state: url.searchParams.get('state'), id_token: idToken, bind: opts.bind ?? start.body.bind });
  return { start, complete };
}

async function linkIdentity(h: Harness, uid: string, provider: 'google' | 'apple', sub: string, email?: string) {
  const { complete } = await runFlow(h, 'link', provider, sub, { auth: fresh(h, uid), email });
  assert.equal(complete.body.kind, 'link');
  return post(h, '/api/auth/identity/link/confirm', { ticket: complete.body.ticket }, fresh(h, uid));
}

test('providers stay off until configured; malformed IDs stay off', async () => {
  assert.deepEqual(providersFromEnv({}), {});
  assert.deepEqual(providersFromEnv({ IDENTITY_GOOGLE_CLIENT_ID: 'not-a-client', IDENTITY_APPLE_SERVICES_ID: 'nodots' }), {});
  const h = await harness({ providers: {} });
  try {
    const r = await fetch(`${h.base}/api/auth/identity/providers`);
    assert.deepEqual(await r.json(), { apple: false, google: false });
    assert.equal((await post(h, '/api/auth/identity/signin/start', { provider: 'google' })).body.code, 'unavailable');
  } finally { await h.close(); }
  const env = read('.env.example');
  assert.match(env, /IDENTITY_GOOGLE_CLIENT_ID=""/);
  assert.match(env, /IDENTITY_APPLE_SERVICES_ID=""/);
});

test('an identity that is not linked is refused and never creates an account', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-judge', 'judge@example.test');
    const before = fs.readFileSync(path.join(h.dir, 'identity-governance.json'), 'utf8');
    const { complete } = await runFlow(h, 'signin', 'google', 'google-sub-unknown', { email: 'someone@gmail.com' });
    assert.equal(complete.body.redirect, '/?idp=not-linked&provider=google');
    assert.equal(complete.body.ticket, undefined);
    assert.deepEqual(h.minted, []);
    assert.equal(fs.readFileSync(path.join(h.dir, 'identity-governance.json'), 'utf8'), before, 'no account, invitation or grant is written');
    assert.deepEqual(h.store.linksFor('google-sub-unknown'), []);
    assert.match(identityMessage('not-linked', 'google'), /غير مربوط/);
  } finally { await h.close(); }
});

test('an IdP email equal to an admin address grants nothing', async () => {
  const h = await harness();
  try {
    /* مدير الجهة حسابٌ ببريد ADMIN_EMAIL. ومهاجمٌ يملك حساب قوقل بالبريد نفسه (موثَّقًا). */
    const adminInv = h.governance.createInvitation({ uid: 'owner', role: 'super_admin', organizationId: '__platform__' } as any, { email: ADMIN_EMAIL, displayName: 'Org Admin', requestedRole: 'org_admin', organizationId: 'org-1', reason: 'Bootstrap org admin' });
    h.governance.activate({ uid: 'fb-admin', email: ADMIN_EMAIL }, adminInv.activationToken);
    provision(h, 'fb-attacker', 'attacker@example.test');

    /* ١) غير مربوط: البريد المطابق لا يفتح حساب المدير ولا أي حساب. */
    const first = await runFlow(h, 'signin', 'google', 'attacker-google-sub', { email: ADMIN_EMAIL });
    assert.equal(first.complete.body.redirect, '/?idp=not-linked&provider=google');
    assert.deepEqual(h.minted, []);

    /* ٢) يربطه المهاجم بحسابه هو ثم يدخل: يُفتح حسابه هو بدوره هو، لا حساب المدير ولا دوره. */
    const linked = await linkIdentity(h, 'fb-attacker', 'google', 'attacker-google-sub', ADMIN_EMAIL);
    assert.equal(linked.body.outcome, 'linked');
    const again = await runFlow(h, 'signin', 'google', 'attacker-google-sub', { email: ADMIN_EMAIL });
    const redeemed = await post(h, '/api/auth/identity/redeem', { ticket: again.complete.body.ticket });
    assert.equal(redeemed.status, 200);
    assert.deepEqual(h.minted, ['fb-attacker']);
    assert.equal(redeemed.body.customToken, 'custom-token-fb-attacker');
    assert.equal(h.governance.identityForUid('fb-attacker', 'comp-a')?.grant.role, 'participant');
    assert.equal(h.governance.identityForUid('fb-admin')?.grant.role, 'org_admin');
    /* لا يُحفظ البريد في الربط؛ التسمية مختصرة. */
    const stored = fs.readFileSync(path.join(h.dir, 'identity-links.json'), 'utf8');
    assert.doesNotMatch(stored, /admin@example\.test/);
    assert.doesNotMatch(stored, /attacker-google-sub/);
  } finally { await h.close(); }
});

test('the custom token carries no extra claims (roles come only from the identity registry)', async () => {
  const calls: unknown[][] = [];
  const fake = { setCustomUserClaims: async () => {}, createCustomToken: async (...args: unknown[]) => { calls.push(args); return 't'; } };
  assert.equal(await mintFirebaseSignInToken('uid-1', fake as any), 't');
  assert.deepEqual(calls, [['uid-1']]);
  const sec = await firebaseUserSecurity('uid-1', { setCustomUserClaims: async () => {}, getUser: async () => ({ disabled: false, tokensValidAfterTime: 'Thu, 10 Dec 2026 10:00:00 GMT', multiFactor: { enrolledFactors: [{}] } }) } as any);
  assert.deepEqual(sec, { disabled: false, mfaEnrolled: true, tokensValidAfterMs: Date.parse('Thu, 10 Dec 2026 10:00:00 GMT'), claimRoles: [], privilegedClaim: false });
  assert.equal(await firebaseUserSecurity('uid-1', { setCustomUserClaims: async () => {}, getUser: async () => { throw Object.assign(new Error('x'), { code: 'auth/internal-error' }); } } as any), null);
});

test('linking and signing in do not change any grant (judging, scoring, draw, appeals)', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-ops', 'ops@example.test');
    provision(h, 'fb-judge', 'judge@example.test', 'head_judge');
    const grantsBefore = JSON.stringify(JSON.parse(fs.readFileSync(path.join(h.dir, 'identity-governance.json'), 'utf8')).grants);
    assert.equal((await linkIdentity(h, 'fb-ops', 'apple', 'apple-sub-1')).body.outcome, 'linked');
    const { complete } = await runFlow(h, 'signin', 'apple', 'apple-sub-1');
    assert.equal((await post(h, '/api/auth/identity/redeem', { ticket: complete.body.ticket })).status, 200);
    /* المحكّم لا يربط أصلًا. */
    assert.equal((await post(h, '/api/auth/identity/link/start', { provider: 'google' }, fresh(h, 'fb-judge'))).body.code, 'excluded');
    const grantsAfter = JSON.stringify(JSON.parse(fs.readFileSync(path.join(h.dir, 'identity-governance.json'), 'utf8')).grants);
    assert.equal(grantsAfter, grantsBefore);
    assert.equal(h.governance.identityForUid('fb-ops', 'comp-a')?.grant.role, 'participant');
    assert.equal(h.governance.identityForUid('fb-judge', 'comp-a')?.grant.role, 'head_judge');
  } finally { await h.close(); }
});

test('forged, foreign, replayed or unbound returns are refused', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-judge', 'judge@example.test');
    await linkIdentity(h, 'fb-judge', 'google', 'g-1');
    const cases: [string, Parameters<typeof runFlow>[4]][] = [
      ['other key', { key: 'other' }],
      ['other audience', { tamper: c => { c.aud = '999999999-x.apps.googleusercontent.com'; } }],
      ['other issuer', { tamper: c => { c.iss = 'https://evil.example'; } }],
      ['other nonce', { tamper: c => { c.nonce = 'x'.repeat(43); } }],
      ['foreign azp', { tamper: c => { c.azp = 'someone-else'; } }],
    ];
    for (const [name, opts] of cases) {
      const { complete } = await runFlow(h, 'signin', 'google', 'g-1', opts);
      assert.equal(complete.body.redirect, '/?idp=failed&provider=google', name);
    }
    const unbound = await runFlow(h, 'signin', 'google', 'g-1', { bind: 'A'.repeat(43) });
    assert.equal(unbound.complete.body.redirect, '/?idp=expired&provider=google');
    /* الحالة لمرةٍ واحدة، والتذكرة لمرةٍ واحدة. */
    const ok = await runFlow(h, 'signin', 'google', 'g-1');
    const url = new URL(ok.start.body.url);
    const replay = await post(h, '/api/auth/identity/google/complete', { state: url.searchParams.get('state'), id_token: await h.sign({ iss: 'https://accounts.google.com', aud: GOOGLE_ID, sub: 'g-1', nonce: url.searchParams.get('nonce') }), bind: ok.start.body.bind });
    assert.equal(replay.body.redirect, '/?idp=expired&provider=google');
    assert.equal((await post(h, '/api/auth/identity/redeem', { ticket: ok.complete.body.ticket })).status, 200);
    assert.equal((await post(h, '/api/auth/identity/redeem', { ticket: ok.complete.body.ticket })).body.code, 'expired');
    /* HS256 بمفتاح مشترك لا يُقبل. */
    const hs = await new SignJWT({ sub: 'g-1' }).setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode('x'.repeat(32)));
    const start = await post(h, '/api/auth/identity/signin/start', { provider: 'google' });
    const u2 = new URL(start.body.url);
    assert.equal((await post(h, '/api/auth/identity/google/complete', { state: u2.searchParams.get('state'), id_token: hs, bind: start.body.bind })).body.redirect, '/?idp=failed&provider=google');
    /* طلبٌ من موقعٍ آخر يُرفض قبل أي عمل. */
    const cross = await fetch(`${h.base}/api/auth/identity/signin/start`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }, body: JSON.stringify({ provider: 'google' }) });
    assert.equal(cross.status, 403);
  } finally { await h.close(); }
});

test('only a fresh, signed-in, linkable account can link; one identity per account and per provider', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-a', 'a@example.test');
    provision(h, 'fb-b', 'b@example.test');
    assert.equal((await post(h, '/api/auth/identity/link/start', { provider: 'google' })).body.code, 'session-ended');
    assert.equal((await post(h, '/api/auth/identity/link/start', { provider: 'google' }, `Bearer test:fb-a:${h.clock.now - 11 * 60_000}`)).body.code, 'reauth-required');
    assert.equal((await post(h, '/api/auth/identity/link/start', { provider: 'google' }, fresh(h, 'unknown-uid'))).body.code, 'session-ended');
    assert.equal((await linkIdentity(h, 'fb-a', 'google', 'shared-sub')).body.outcome, 'linked');
    assert.equal((await linkIdentity(h, 'fb-a', 'google', 'shared-sub')).body.outcome, 'already-linked');
    assert.equal((await linkIdentity(h, 'fb-b', 'google', 'shared-sub')).body.outcome, 'linked-elsewhere');
    assert.equal((await linkIdentity(h, 'fb-a', 'google', 'second-sub')).body.outcome, 'provider-taken');
    /* تذكرة ربطٍ لحسابٍ لا يؤكّدها حسابٌ آخر. */
    const { complete } = await runFlow(h, 'link', 'apple', 'apple-x', { auth: fresh(h, 'fb-a') });
    assert.equal((await post(h, '/api/auth/identity/link/confirm', { ticket: complete.body.ticket }, fresh(h, 'fb-b'))).body.code, 'session-ended');
    /* حسابٌ بعاملٍ ثانٍ لا يُربط. */
    h.security.set('fb-b', { disabled: false, mfaEnrolled: true, tokensValidAfterMs: 0 });
    assert.equal((await post(h, '/api/auth/identity/link/start', { provider: 'apple' }, fresh(h, 'fb-b'))).body.code, 'mfa-protected');
  } finally { await h.close(); }
});

test('default deny: every governance role except the public ones is refused, and refused accounts get no linking UI', async () => {
  assert.deepEqual([...LINKABLE_ROLES].sort(), ['guardian', 'participant']);
  for (const role of ALL_GOVERNANCE_ROLES) {
    const allowed = role === 'participant' || role === 'guardian';
    assert.equal(rolesMayLink([role]), allowed, role);
    if (!allowed) assert.equal(rolesMayLink(['participant', role]), false, `${role} wins over a public grant`);
  }
  assert.equal(rolesMayLink([]), false, 'no known role: no link');
  assert.equal(rolesMayLink(['some_future_role']), false, 'a role added later is refused until allowlisted');
  const h = await harness();
  try {
    provision(h, 'fb-judge', 'judge@example.test', 'judge');
    provision(h, 'fb-comp', 'comp@example.test', 'comp_admin');
    provision(h, 'fb-ops', 'ops@example.test', 'ops_manager');
    /* أدوارٌ لا تصدرها دعوة مدير الجهة: تُكتب في السجل كما تكون. */
    provision(h, 'fb-cast', 'cast@example.test', 'ops_manager'); setRegistryRole(h, 'fb-cast', 'broadcast_operator');
    provision(h, 'fb-help', 'help@example.test', 'ops_manager'); setRegistryRole(h, 'fb-help', 'support_agent');
    for (const uid of ['fb-judge', 'fb-comp', 'fb-ops', 'fb-cast', 'fb-help']) {
      assert.equal((await post(h, '/api/auth/identity/link/start', { provider: 'google' }, fresh(h, uid))).body.code, 'excluded', uid);
      const r = await fetch(`${h.base}/api/auth/identity/links`, { headers: { authorization: fresh(h, uid) } });
      const body = await r.json() as any;
      assert.equal(body.available, false, uid);
      assert.deepEqual(body.links, [], uid);
    }
  } finally { await h.close(); }
  const server = read('server.ts');
  assert.match(server, /const linkable=rolesMayLink\(profile\.roles\)&&!security\.privilegedClaim&&security\.claimRoles\.every\(r=>rolesMayLink\(\[r\]\)\)&&!profile\.roles\.some\(r=>mfaRequiredForRole\(r\)\)/);
  /* الواجهة: الحساب الذي لا يُربط لا يرى القسم ولا صفًّا ولا زرًّا معطّلًا. */
  const ui = read('src/components/auth/LinkedSignIn.tsx');
  const settings = ui.slice(ui.indexOf('export const LinkedAccountsSection'));
  assert.match(settings, /if \(surface === 'none' \|\| !state \|\| !state\.available\) return null;/);
  assert.doesNotMatch(settings, /state\.reason|message\(ar, 'excluded'\)|message\(ar, 'mfa-protected'\)/);
});

test('a lagging Firebase role claim refuses linking and linked sign-in even when the registry says public', async () => {
  assert.deepEqual(roleClaimsOf({ role: 'judge' }), { roles: ['judge'], privileged: false });
  assert.deepEqual(roleClaimsOf({ roles: ['participant', 'org_admin'] }), { roles: ['participant', 'org_admin'], privileged: false });
  assert.equal(roleClaimsOf({ admin: true }).privileged, true);
  assert.deepEqual(roleClaimsOf(null), { roles: [], privileged: false });
  const sec = await firebaseUserSecurity('uid-1', { setCustomUserClaims: async () => {}, getUser: async () => ({ disabled: false, customClaims: { role: 'head_judge', org_id: 'org-1' } }) } as any);
  assert.deepEqual(sec?.claimRoles, ['head_judge']);
  const h = await harness();
  try {
    provision(h, 'fb-p', 'p@example.test');
    assert.equal((await linkIdentity(h, 'fb-p', 'google', 'g-claim')).body.outcome, 'linked');
    /* السجل يقول «متسابق»، ومطالبة Firebase ما زالت «محكّم»: لا دخول ولا ربط. */
    h.security.set('fb-p', { disabled: false, mfaEnrolled: false, tokensValidAfterMs: 0, claimRoles: ['judge'] });
    const { complete } = await runFlow(h, 'signin', 'google', 'g-claim');
    assert.equal(complete.body.redirect, '/?idp=not-linked&provider=google');
    assert.equal((await post(h, '/api/auth/identity/link/start', { provider: 'apple' }, fresh(h, 'fb-p'))).body.code, 'excluded');
    h.security.set('fb-p', { disabled: false, mfaEnrolled: false, tokensValidAfterMs: 0, claimRoles: ['participant'], privilegedClaim: true });
    assert.equal((await post(h, '/api/auth/identity/link/start', { provider: 'apple' }, fresh(h, 'fb-p'))).body.code, 'excluded');
    assert.deepEqual(h.minted, []);
  } finally { await h.close(); }
});

test('granting a staff role drops existing links, so they never come back when the role is removed', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-p', 'p@example.test');
    assert.equal((await linkIdentity(h, 'fb-p', 'google', 'g-dormant')).body.outcome, 'linked');
    assert.equal(h.store.linksFor('fb-p').length, 1);
    /* الحساب نفسه يُدعى محكّمًا: يُفعَّل الدور فتسقط روابطه في الحال. */
    const inv = h.governance.createInvitation(orgAdmin, { email: 'p@example.test', displayName: 'User fb-p', requestedRole: 'judge', competitionId: 'comp-b', reason: 'Assign judge for comp B' });
    h.governance.activate({ uid: 'fb-p', email: 'p@example.test' }, inv.activationToken);
    assert.equal(h.store.linksFor('fb-p').length, 0, 'links dropped on the privileged grant');
    /* سُحب دور التحكيم لاحقًا وعاد الحساب عامًا: الربط القديم لا يعود. */
    setRegistryRole(h, 'fb-p', 'participant');
    h.clock.now += 10;
    const { complete } = await runFlow(h, 'signin', 'google', 'g-dormant');
    assert.equal(complete.body.redirect, '/?idp=not-linked&provider=google');
    assert.deepEqual(h.minted, []);
  } finally { await h.close(); }
  assert.match(read('server/identity-governance.ts'), /this\.write\(s\);\n    this\.notifyPrivilegedGrant\(base\.uid,grant\.role\);/);
  assert.match(read('server.ts'), /identityGovernance\.onPrivilegedGrant=\(uid\)=>\{[^\n]*revokeIdentityLinks\(identityLinkStore,uid\)/);
});

test('links are revoked on password change/reset and account deletion', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-a', 'a@example.test');
    await linkIdentity(h, 'fb-a', 'google', 'g-a');
    /* ١) كلمة مرور تغيّرت في Firebase (tokensValidAfterTime تقدّم): الربط ساقط ولو بقي سجلّه. */
    h.security.set('fb-a', { disabled: false, mfaEnrolled: false, tokensValidAfterMs: h.clock.now + 1 });
    h.clock.now += 5;
    assert.equal((await runFlow(h, 'signin', 'google', 'g-a')).complete.body.redirect, '/?idp=not-linked&provider=google');
    /* ويُعاد ربطه بعد ذلك عمدًا فقط. */
    assert.equal((await linkIdentity(h, 'fb-a', 'google', 'g-a')).body.outcome, 'linked');
    /* ٢) إعادة التعيين وحذف الحساب: الخادم يسقط الروابط صراحةً. */
    assert.equal(revokeIdentityLinks(h.store, 'fb-a', h.clock.now), 1);
    assert.deepEqual(h.store.linksFor('fb-a'), []);
    assert.equal((await runFlow(h, 'signin', 'google', 'g-a')).complete.body.redirect, '/?idp=not-linked&provider=google');
    /* ٣) حسابٌ حُذف من سجل الهويات لا يدخل، ولو رُبط بعد الإسقاط. */
    h.clock.now += 10;
    assert.equal((await linkIdentity(h, 'fb-a', 'google', 'g-a')).body.outcome, 'linked');
    h.governance.selfDelete('fb-a');
    assert.equal((await runFlow(h, 'signin', 'google', 'g-a')).complete.body.redirect, '/?idp=not-linked&provider=google');
  } finally { await h.close(); }
  const server = read('server.ts');
  assert.match(server, /markPasswordResetIssued\(actor,request\.id,shareToken,expiresAt\);\n\s+\/\*[^\n]*\*\/\n\s+dropIdentityLinks\(identityGovernance\.accountUidForResetRequest\(request\.id\)\)/);
  assert.match(server, /consumePasswordResetShare\(requestId,[^\n]*dropIdentityLinks\(identityGovernance\.accountUidForResetRequest\(requestId\)\)/);
  assert.match(server, /selfDelete\(base\.uid\)\.accounts\}catch[^\n]*\}\}dropIdentityLinks\(base\.uid\)/);
});

test('iPhone sheet: ticket returns in the fragment of our https path and needs the PKCE verifier', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-a', 'a@example.test');
    await linkIdentity(h, 'fb-a', 'apple', 'apple-a');
    const verifier = 'v'.repeat(64);
    const challenge = pkceChallenge(verifier);
    assert.deepEqual((await post(h, '/api/auth/identity/signin/start', { provider: 'apple', native: { challenge } })).body, { native: true });
    const page = await fetch(`${h.base}/api/auth/identity/app/start?challenge=${challenge}`, { redirect: 'manual' });
    const html = await page.text();
    assert.match(page.headers.get('content-security-policy') || '', /script-src 'self'/);
    const bind = /data-bind="([^"]+)"/.exec(html)![1];
    const url = new URL(/data-url="([^"]+)"/.exec(html)![1].replace(/&amp;/g, '&'));
    const idToken = await h.sign({ iss: 'https://appleid.apple.com', aud: APPLE_ID, sub: 'apple-a', nonce: url.searchParams.get('nonce') });
    const done = await post(h, '/api/auth/identity/apple/complete', { state: url.searchParams.get('state'), id_token: idToken, bind });
    const m = /^http:\/\/localhost:\d+\/app-handoff\/done#code=([A-Za-z0-9_-]{43})$/.exec(done.body.redirect);
    assert.ok(m, done.body.redirect);
    assert.equal(done.body.ticket, undefined);
    assert.equal((await post(h, '/api/auth/identity/redeem', { ticket: m![1] })).body.code, 'expired', 'no verifier, no sign-in');
  } finally { await h.close(); }
});

test('route allowlist matches what is registered', async () => {
  const app = express();
  registerIdentityLinkRoutes(app, { store: { getLink: () => undefined, linksFor: () => [], putLink() {}, deleteLink: () => false, revokedAt: () => 0, markRevoked() {} }, production: true, providers: {}, sessionOf: async () => null, findAccount: async () => null, mintSignInToken: async () => '', audit() {} });
  const stack = ((app as any)._router?.stack || (app as any).router?.stack) as any[];
  const registered = stack.filter(l => l.route).flatMap(l => Object.keys(l.route.methods).map(m => [m.toUpperCase(), l.route.path]));
  assert.deepEqual(registered.map(x => x.join(' ')).sort(), IDENTITY_ROUTES.map(x => x.join(' ')).sort());
});

test('no token, sub, ticket or email reaches logs, audit or the link file', async () => {
  const lines: string[] = [];
  const original = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  for (const k of Object.keys(original) as (keyof typeof original)[]) (console as any)[k] = (...args: unknown[]) => lines.push(args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' '));
  const h = await harness();
  const secrets: string[] = [];
  try {
    provision(h, 'fb-a', 'a@example.test');
    const linked = await runFlow(h, 'link', 'google', 'very-secret-sub', { auth: fresh(h, 'fb-a'), email: 'private.person@gmail.com' });
    secrets.push(linked.complete.body.ticket);
    await post(h, '/api/auth/identity/link/confirm', { ticket: linked.complete.body.ticket }, fresh(h, 'fb-a'));
    const signin = await runFlow(h, 'signin', 'google', 'very-secret-sub');
    secrets.push(signin.complete.body.ticket);
    await post(h, '/api/auth/identity/redeem', { ticket: signin.complete.body.ticket });
    await runFlow(h, 'signin', 'google', 'very-secret-sub', { key: 'other' });
    await runFlow(h, 'signin', 'google', 'unlinked-secret-sub', { email: 'private.person@gmail.com' });
  } finally {
    Object.assign(console, original);
  }
  try {
    const audit = fs.readdirSync(h.dir).filter(f => f.startsWith('identity-audit-')).map(f => fs.readFileSync(path.join(h.dir, f), 'utf8')).join('\n');
    const linksFile = fs.readFileSync(path.join(h.dir, 'identity-links.json'), 'utf8');
    assert.match(audit, /IDENTITY_LINK_LINKED/);
    assert.match(audit, /IDENTITY_LINK_SIGNIN/);
    const haystacks = [lines.join('\n'), audit, JSON.stringify(h.audits), linksFile];
    for (const hay of haystacks) {
      for (const needle of ['very-secret-sub', 'unlinked-secret-sub', 'private.person@gmail.com', 'eyJ', ...secrets]) assert.equal(hay.includes(needle), false, `leaked ${needle.slice(0, 6)}…`);
    }
    assert.ok(linksFile.includes(subjectHash('google', 'very-secret-sub')));
  } finally { await h.close(); }
});

test('buttons are hidden on Android, the Mac app, older iPhone builds and the demo', () => {
  const base = { userAgent: '', capacitorNative: false, macShell: false, iosSheetBridge: false, demo: false };
  assert.equal(identitySurface(base), 'web');
  assert.equal(identitySurface({ ...base, capacitorNative: true }), 'none', 'Android shell / iPhone without the sheet');
  assert.equal(identitySurface({ ...base, capacitorNative: true, iosSheetBridge: true }), 'ios-sheet');
  assert.equal(identitySurface({ ...base, macShell: true }), 'none');
  assert.equal(identitySurface({ ...base, macShell: true, iosSheetBridge: true, capacitorNative: true }), 'none');
  assert.equal(identitySurface({ ...base, demo: true }), 'none');
});

test('Arabic copy uses Arabic provider names, never Latin ones', () => {
  const ui = read('src/components/auth/LinkedSignIn.tsx') + read('shared/linked-sign-in.ts');
  for (const line of ui.split('\n')) {
    for (const m of line.matchAll(/'([^']*[؀-ۿ][^']*)'/g)) assert.doesNotMatch(m[1], /Apple|Google/, m[1]);
  }
});

/* ---------- علم الجهاز: الأزرار لا تظهر إلا لمزوّدٍ مربوطٍ من هذا الجهاز ---------- */
const memoryStorage = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, String(v)); }, removeItem: (k: string) => { m.delete(k); } }; };
const BOTH_ON = { apple: true, google: true };

test('login buttons: no device flag means no buttons, even with both providers enabled', () => {
  const s = memoryStorage();
  assert.deepEqual(readLinkedProviders(s), []);
  assert.deepEqual(loginButtonProviders(BOTH_ON, readLinkedProviders(s)), []);
  s.setItem(LINKED_PROVIDERS_STORAGE_KEY, 'not json');
  assert.deepEqual(loginButtonProviders(BOTH_ON, readLinkedProviders(s)), [], 'a corrupt flag shows nothing');
  assert.deepEqual(loginButtonProviders(BOTH_ON, readLinkedProviders(null)), [], 'no storage shows nothing');
});

test('login buttons: a flagged provider shows only while the server also enables it', () => {
  const s = memoryStorage();
  rememberLinkedProvider('google', s);
  assert.deepEqual(loginButtonProviders(BOTH_ON, readLinkedProviders(s)), ['google']);
  assert.deepEqual(loginButtonProviders({ apple: true, google: false }, readLinkedProviders(s)), [], 'server off wins over the flag');
  rememberLinkedProvider('apple', s);
  rememberLinkedProvider('apple', s);
  assert.deepEqual(loginButtonProviders(BOTH_ON, readLinkedProviders(s)), ['apple', 'google']);
});

test('login buttons: unlinking removes the button; an empty links list clears the flag', () => {
  const s = memoryStorage();
  syncLinkedProviders([{ provider: 'apple' }, { provider: 'google' }], s);
  forgetLinkedProvider('apple', s);
  assert.deepEqual(loginButtonProviders(BOTH_ON, readLinkedProviders(s)), ['google']);
  forgetLinkedProvider('google', s);
  assert.equal(s.getItem(LINKED_PROVIDERS_STORAGE_KEY), null, 'the key is gone once nothing is linked');
  syncLinkedProviders([{ provider: 'google' }], s);
  syncLinkedProviders([], s);
  assert.equal(s.getItem(LINKED_PROVIDERS_STORAGE_KEY), null);
  assert.deepEqual(loginButtonProviders(BOTH_ON, readLinkedProviders(s)), []);
});

test('the device flag holds provider names only — never an id, email, sub or token', () => {
  const s = memoryStorage();
  syncLinkedProviders([
    { provider: 'google', label: 'admin@example.com', sub: '1234567890', token: 'eyJhbGciOi' } as any,
    { provider: 'evil@example.com' },
    { provider: 'apple' },
  ], s);
  writeLinkedProviders([...readLinkedProviders(s), 'eyJhbGciOiJSUzI1NiJ9.x.y', { sub: '1' }], s);
  const raw = s.getItem(LINKED_PROVIDERS_STORAGE_KEY)!;
  assert.deepEqual(JSON.parse(raw), ['apple', 'google']);
  assert.match(raw, /^\[("(apple|google)",?)*\]$/);
  for (const leak of ['@', 'admin', '1234567890', 'eyJ', 'sub']) assert.ok(!raw.includes(leak), `flag must not hold ${leak}`);
  s.setItem(LINKED_PROVIDERS_STORAGE_KEY, JSON.stringify(['google', 'someone@example.com', 42]));
  assert.deepEqual(readLinkedProviders(s), ['google'], 'unknown values in a tampered flag are ignored');
});

test('the login screen and the iPhone sheet read the device flag; settings keeps its link section', () => {
  const ui = fs.readFileSync(path.join(process.cwd(), 'src/components/auth/LinkedSignIn.tsx'), 'utf8');
  const buttons = ui.slice(ui.indexOf('export const LinkedSignInButtons'), ui.indexOf('type Shown'));
  assert.match(buttons, /loginButtonProviders\(enabled, onDevice\)/);
  assert.match(buttons, /readLinkedProviders\(\)/);
  const settings = ui.slice(ui.indexOf('export const LinkedAccountsSection'));
  assert.match(settings, /syncLinkedProviders\(links\)/);
  assert.match(settings, /forgetLinkedProvider\(provider\)/);
  assert.doesNotMatch(settings, /readLinkedProviders|loginButtonProviders/, 'the settings section never hides behind the flag');
});

test('the return pages carry no runtime value in script: keys are literal and match the shared constants', () => {
  const src = read('server/identity-links.ts');
  const scripts = src.slice(src.indexOf('const START_SCRIPT'), src.indexOf('/* ── المسارات'));
  assert.doesNotMatch(scripts, /\$\{/, 'no interpolation inside the served scripts');
  assert.ok(scripts.includes(JSON.stringify(IDENTITY_BIND_STORAGE_KEY)));
  assert.ok(scripts.includes(JSON.stringify(IDENTITY_TICKET_STORAGE_KEY)));
});

test('a password-reset share token is stored with salted scrypt, never a fast hash, and still verifies once', () => {
  const src = read('server/identity-governance.ts');
  assert.match(src, /request\.shareTokenHash=sealResetShare\(shareToken\);/);
  assert.match(src, /if\(!resetShareMatches\(String\(shareToken\|\|''\),request\.shareTokenHash\)\)throw new Error\('PASSWORD_RESET_TOKEN_INVALID'\)/);
  assert.doesNotMatch(src, /shareTokenHash=hash\(|hash\(String\(shareToken/);
  assert.match(src, /crypto\.scryptSync\(token,salt,32,RESET_SCRYPT\)/);
});

test('a reset request resolves to the account uid in the registry, never to a copy in the request', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-r', 'r@example.test', 'judge');
    const request = h.governance.requestPasswordReset('r@example.test') as any;
    assert.ok(request?.id);
    assert.equal(h.governance.accountUidForResetRequest(request.id), 'fb-r');
    /* نسخةٌ مزوّرة داخل الطلب لا تُتّبع: الحساب يُطابَق بمعرّفه في سجل الحسابات. */
    const file = path.join(h.dir, 'identity-governance.json');
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const r of state.passwordResetRequests || []) r.uid = 'someone-else';
    fs.writeFileSync(file, JSON.stringify(state, null, 2));
    const later = new Date(Date.now() + 9000); fs.utimesSync(file, later, later);
    assert.equal(h.governance.accountUidForResetRequest(request.id), 'fb-r');
    assert.equal(h.governance.accountUidForResetRequest('no-such-request'), '');
  } finally { await h.close(); }
});

/* ---------- كل مسارٍ ينتهي بدورٍ غير عام يُسقط الروابط (updateGrant / resumeGrant / resumeAccount) ---------- */
/* مدير المنصة وحده يدير حسابًا عامًا (مدير الجهة لا يمنح دورًا عامًا). */
const platformAdmin = { uid: 'owner-1', role: 'super_admin' as const, organizationId: '__platform__' };
const grantOf = (h: Harness, uid: string, role: string) => {
  const state = JSON.parse(fs.readFileSync(path.join(h.dir, 'identity-governance.json'), 'utf8'));
  const ids = new Set(state.accounts.filter((a: any) => a.uid === uid).map((a: any) => a.id));
  return state.grants.find((g: any) => ids.has(g.accountId) && g.role === role)!;
};
const signinRedirect = async (h: Harness, sub: string) => (await runFlow(h, 'signin', 'google', sub)).complete.body.redirect;

test('updateGrant: participant → link → judge drops the link; demoted back to participant it stays dead', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-u', 'u@example.test');
    assert.equal((await linkIdentity(h, 'fb-u', 'google', 'g-upd')).body.outcome, 'linked');
    const grant = grantOf(h, 'fb-u', 'participant');
    h.governance.updateGrant(platformAdmin, grant.id, { role: 'judge', reason: 'Promoted to the judging panel' });
    assert.equal(h.store.linksFor('fb-u').length, 0, 'the role change dropped the link');
    setRegistryRole(h, 'fb-u', 'participant');
    h.clock.now += 10;
    assert.equal(await signinRedirect(h, 'g-upd'), '/?idp=not-linked&provider=google');
    assert.deepEqual(h.minted, []);
  } finally { await h.close(); }
});

test('resumeGrant: resuming a suspended staff grant drops links; after the grant is suspended again they stay dead', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-g', 'g@example.test');
    const inv = h.governance.createInvitation(orgAdmin, { email: 'g@example.test', displayName: 'User fb-g', requestedRole: 'judge', competitionId: 'comp-b', reason: 'Assign judge for comp B' });
    h.governance.activate({ uid: 'fb-g', email: 'g@example.test' }, inv.activationToken);
    const judge = grantOf(h, 'fb-g', 'judge');
    h.governance.suspendGrant(orgAdmin, judge.id, 'Judge rests this round');
    h.clock.now += 10;
    /* التحكيم معلَّق، والحساب عامٌّ فعليًا: يربط. */
    assert.equal((await linkIdentity(h, 'fb-g', 'google', 'g-res')).body.outcome, 'linked');
    h.governance.resumeGrant(orgAdmin, judge.id, 'Judge returns to the panel');
    assert.equal(h.store.linksFor('fb-g').length, 0, 'resuming the judge grant dropped the link');
    h.governance.suspendGrant(orgAdmin, judge.id, 'Judge rests again');
    h.clock.now += 10;
    assert.equal(await signinRedirect(h, 'g-res'), '/?idp=not-linked&provider=google');
    assert.deepEqual(h.minted, []);
  } finally { await h.close(); }
});

test('resumeAccount: resuming an account that brings a staff grant back drops links', async () => {
  const h = await harness();
  try {
    provision(h, 'fb-a2', 'a2@example.test');
    const inv = h.governance.createInvitation(orgAdmin, { email: 'a2@example.test', displayName: 'User fb-a2', requestedRole: 'judge', competitionId: 'comp-b', reason: 'Assign judge for comp B' });
    h.governance.activate({ uid: 'fb-a2', email: 'a2@example.test' }, inv.activationToken);
    const judge = grantOf(h, 'fb-a2', 'judge');
    h.governance.suspendGrant(orgAdmin, judge.id, 'Judge rests this round');
    h.clock.now += 10;
    assert.equal((await linkIdentity(h, 'fb-a2', 'google', 'g-acc')).body.outcome, 'linked');
    const account = JSON.parse(fs.readFileSync(path.join(h.dir, 'identity-governance.json'), 'utf8')).accounts.find((a: any) => a.uid === 'fb-a2');
    h.governance.suspend(platformAdmin, account.id, 'Account paused for review');
    h.governance.resumeAccount(platformAdmin, account.id, 'Review finished, account back');
    assert.equal(h.store.linksFor('fb-a2').length, 0, 'resuming the account (and its judge grant) dropped the link');
    h.governance.suspendGrant(orgAdmin, judge.id, 'Judge rests again');
    h.clock.now += 10;
    assert.equal(await signinRedirect(h, 'g-acc'), '/?idp=not-linked&provider=google');
  } finally { await h.close(); }
  const src = read('server/identity-governance.ts');
  for (const fn of ['resumeAccount', 'updateGrant', 'resumeGrant']) {
    const body = src.slice(src.indexOf(`  ${fn}(actor`), src.indexOf('\n  }', src.indexOf(`  ${fn}(actor`)));
    assert.match(body, /this\.notifyPrivilegedAccount\(s,/, `${fn} notifies`);
  }
});
