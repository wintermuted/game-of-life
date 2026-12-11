import assert from 'node:assert/strict';
import { createHash, createHmac, pbkdf2Sync } from 'node:crypto';
import { test } from 'node:test';
import { scramVerifier, validatePasswords } from './credentials.js';

test('SCRAM verifiers authenticate the supplied base64url password without embedding it in SQL', (): void => {
  const password = 'a'.repeat(43);
  const verifier = scramVerifier(password);
  const match = /^SCRAM-SHA-256\$4096:([A-Za-z0-9+/=]+)\$([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)$/.exec(
    verifier,
  );
  assert.ok(match);
  const salt = Buffer.from(match[1], 'base64');
  const key = pbkdf2Sync(password, salt, 4096, 32, 'sha256');
  assert.equal(
    match[2],
    createHash('sha256')
      .update(createHmac('sha256', key).update('Client Key').digest())
      .digest('base64'),
  );
  assert.equal(match[3], createHmac('sha256', key).update('Server Key').digest('base64'));
  assert.equal(verifier.includes(password), false);
  assert.notEqual(verifier, scramVerifier(password));
});

test('LOGIN initialization refuses weak, quoted, non-ASCII and reused credentials', (): void => {
  const valid = {
    admin: 'existing-admin-password',
    migration: 'm'.repeat(43),
    runtime: 'r'.repeat(43),
  };
  validatePasswords(valid);
  for (const value of ['short', "a'".repeat(30), 'é'.repeat(43), 'a'.repeat(129)]) {
    assert.throws(() => validatePasswords({ ...valid, runtime: value }));
    assert.throws(() => scramVerifier(value));
  }
  assert.throws(() => validatePasswords({ ...valid, runtime: valid.migration }));
  assert.throws(() => validatePasswords({ ...valid, admin: valid.runtime }));
});
