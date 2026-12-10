import assert from 'node:assert/strict';
import { test } from 'node:test';
import { r2Diagnostic } from './diagnostics.mjs';

test('R2 diagnostics expose only recognized codes and fixed guidance, never raw errors', () => {
  for (const code of [
    '400',
    '403',
    'AccessDenied',
    'InvalidAccessKeyId',
    'SignatureDoesNotMatch',
  ]) {
    const message = r2Diagnostic({
      stderr: `An error occurred (${code}) when calling the GetObject operation: private-token-state`,
    });
    assert.ok(message.includes(`R2 error ${code}.`));
    assert.doesNotMatch(message, /private-token-state/);
  }
  assert.equal(
    r2Diagnostic({ stderr: 'An error occurred (SecretValue) when calling: private-state' }),
    'Unclassified AWS CLI failure. Inspect through a protected operator path.',
  );
  assert.doesNotMatch(
    r2Diagnostic({ error: { code: 'ENOENT', message: 'private-path' } }),
    /private-path/,
  );
});

test('network and credential guidance never includes echoed endpoints or credential details', () => {
  for (const text of [
    'Could not connect to the endpoint URL',
    'SSL validation failed',
    'Unable to locate credentials',
  ]) {
    const message = r2Diagnostic({ stderr: `${text}: https://secret.invalid/private` });
    assert.doesNotMatch(message, /secret.invalid|https:|Unclassified/);
  }
});
