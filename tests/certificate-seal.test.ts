import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MemorySealRegistryStore, ResultSealRegistry } from '../server/result-seal-registry';
import { checkCertificateSeal } from '../server/certificate-seal';

const setup = () => {
  const registry = new ResultSealRegistry(new MemorySealRegistryStore());
  const seal = (sealSha256: string, finalScore: number, sealedAt: string, participantId = 'p1') => registry.record({
    organizationId: 'org', competitionId: 'comp', participantId, sessionId: 's', inputsSha256: `in-${sealSha256}`,
    sealSha256, sealedBy: 'u', sealedAt, finalScore, sealed: {},
  });
  return { registry, seal };
};
const cert = (over: any = {}, leafScore = 92, leafCode = 'A-1') => ({
  organizationId: 'org', competitionId: 'comp', resultSealReference: 'SHA256:aaa',
  disclosed: { participantCode: 'A-1', finalScore: 92 },
  merkleLeafMaterial: JSON.stringify({ v: 'mizan-merkle-v1', disclosed: { participantCode: leafCode, finalScore: leafScore }, salt: 's' }), ...over,
});
const code = (r: any) => (r.ok ? 'OK' : r.code);

test('a certificate for a sealed result passes, with or without a printed score', () => {
  const { registry, seal } = setup(); seal('aaa', 92, '2026-01-01T00:00:00Z');
  assert.equal(code(checkCertificateSeal(registry, cert())), 'OK');
  assert.equal(code(checkCertificateSeal(registry, cert({ disclosed: { participantCode: 'A-1' } }))), 'OK');
});

test('a self-consistent certificate with no server seal is refused', () => {
  const { registry, seal } = setup();
  assert.equal(code(checkCertificateSeal(registry, cert())), 'CERTIFICATE_RESULT_NOT_SEALED');
  seal('aaa', 92, '2026-01-01T00:00:00Z');
  for (const over of [{ resultSealReference: '' }, { resultSealReference: undefined }, { competitionId: 'other' }, { organizationId: 'other' }])
    assert.equal(code(checkCertificateSeal(registry, cert(over))), 'CERTIFICATE_RESULT_NOT_SEALED');
});

test('the score and the proof must be the sealed ones', () => {
  const { registry, seal } = setup(); seal('aaa', 92, '2026-01-01T00:00:00Z');
  assert.equal(code(checkCertificateSeal(registry, cert({ disclosed: { participantCode: 'A-1', finalScore: 99 } }))), 'CERTIFICATE_SCORE_MISMATCH');
  assert.equal(code(checkCertificateSeal(registry, cert({}, 99))), 'CERTIFICATE_PROOF_MISMATCH');
  assert.equal(code(checkCertificateSeal(registry, cert({}, 92, 'B-2'))), 'CERTIFICATE_PROOF_MISMATCH');
  assert.equal(code(checkCertificateSeal(registry, cert({ merkleLeafMaterial: 'x' }))), 'CERTIFICATE_PROOF_MISMATCH');
});

test('an older seal is refused after the result is sealed again', () => {
  const { registry, seal } = setup();
  seal('aaa', 92, '2026-01-01T00:00:00Z'); seal('bbb', 90, '2026-01-02T00:00:00Z');
  assert.equal(code(checkCertificateSeal(registry, cert())), 'CERTIFICATE_SEAL_SUPERSEDED');
});

test('the publish route asks the seal registry and the participant record before publishing', () => {
  const server = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const at = server.indexOf("app.post('/api/certificates/publish'");
  const route = server.slice(at, server.indexOf("app.post('/api/certificates/:number/revoke'"));
  const publish = route.indexOf('certificateRegistry.publish(body)');
  for (const step of ['checkCertificateSeal(', 'CERTIFICATE_PARTICIPANT_MISMATCH', 'RESULT_SEAL_REGISTRY_NOT_CONFIGURED'])
    assert.ok(route.indexOf(step) > 0 && route.indexOf(step) < publish, step);
});
