import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { IdentityGovernanceRepository } from '../server/identity-governance';
import { watchGlanceAccount } from '../src/native/androidWidgets';

test('a first settled sign-in state of nobody wipes the widget', async () => {
  let cleared = 0;
  let next: (user: { uid: string } | null) => void = () => {};
  watchGlanceAccount((listener) => { next = listener; return () => {}; }, { enroll: async () => {}, clear: async () => { cleared++; } });
  assert.equal(cleared, 0, 'nothing before the sign-in is settled');
  next(null);
  assert.equal(cleared, 1);
});

test('the wipe is mounted in App, which every screen is under, not in the publisher the portal does not mount', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.ok(app.indexOf('watchGlanceAccount(') > 0 && app.indexOf('watchGlanceAccount(') < app.indexOf('<AuthPortal/>'));
  assert.ok(!readFileSync('src/native/NativeDataPublisher.tsx', 'utf8').includes('watchGlanceAccount'));
});

test('withdrawing sessions or grants names the account, for its widget keys', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mizan-revoke-'));
  const repo = new IdentityGovernanceRepository(dir);
  const file = path.join(dir, 'identity-governance.json');
  const state = JSON.parse(readFileSync(file, 'utf8'));
  state.sessions.push({ id: 's1', uid: 'u1', accountId: 'a1', deviceId: 'old', status: 'ACTIVE', role: 'participant', organizationId: 'o1', competitionId: 'c1',
    expiresAt: new Date(Date.now() + 3600_000).toISOString() });
  writeFileSync(file, JSON.stringify(state));
  const told: string[] = [];
  repo.onSessionsRevoked = (uid) => { told.push(uid); };
  repo.selfDelete('u1');
  assert.ok(told.includes('u1'));
  // Every place that withdraws a session says so.
  const source = readFileSync('server/identity-governance.ts', 'utf8');
  assert.equal(source.split("x.status='REVOKED';").length, source.split("x.status='REVOKED';this.revoked(x.uid);").length);
  assert.match(readFileSync('server.ts', 'utf8'), /onSessionsRevoked=uid=>\{void widgets\?\.revokeOwner\(uid\)/);
});
