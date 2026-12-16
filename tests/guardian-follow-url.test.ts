import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardianFollowUrl } from '../src/lib/guardian-follow-url';

test('guardian links use the private pass and encode the competition', () => {
  assert.equal(guardianFollowUrl('https://example.com', 'a b', 'mz_guardian_abc'), 'https://example.com/#guardian?comp=a%20b&key=mz_guardian_abc');
});
test('guardian links reject missing, participant and insecure credentials', () => {
  assert.equal(guardianFollowUrl('https://example.com', 'c'), null);
  assert.equal(guardianFollowUrl('https://example.com', 'c', 'mz_journey_abc'), null);
  assert.equal(guardianFollowUrl('http://example.com', 'c', 'mz_guardian_abc'), null);
});
