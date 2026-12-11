import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validatePasswords } from './credentials.js';

test('LOGIN initialization refuses weak, quoted, non-ASCII and reused credentials', (): void => {
  const valid = {
    admin: 'existing-admin-password',
    migration: 'm'.repeat(43),
    runtime: 'r'.repeat(43),
  };
  validatePasswords(valid);
  for (const value of ['short', "a'".repeat(30), 'é'.repeat(43), 'a'.repeat(129)]) {
    assert.throws(() => validatePasswords({ ...valid, runtime: value }));
    assert.throws(() => validatePasswords({ ...valid, migration: value }));
  }
  assert.throws(() => validatePasswords({ ...valid, admin: '' }));
  assert.throws(() => validatePasswords({ ...valid, runtime: valid.migration }));
  assert.throws(() => validatePasswords({ ...valid, admin: valid.runtime }));
});
