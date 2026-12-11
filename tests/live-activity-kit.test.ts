/** The shared Live Activity kit is copied from Order-New-2026 and must not be edited here (apple/LiveActivityKit/README.md). */
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('apple/LiveActivityKit matches its manifest', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../apple/LiveActivityKit/verify.mjs', import.meta.url))], { stdio: 'pipe' });
});
