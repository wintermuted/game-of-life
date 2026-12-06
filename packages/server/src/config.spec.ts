import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateSettings, type Settings } from './config.js';

test('configuration requires canonical HTTPS and distinct cookie hosts outside the explicit local harness', (): void => {
  const old = process.env.LOCAL_IDENTITY_TEST;
  delete process.env.LOCAL_IDENTITY_TEST;
  const base: Settings = {
    app: 'a',
    origin: 'https://a.example.com',
    issuer: 'https://identity.example.com/api/auth',
    clientId: 'client-a',
    clientSecret: 'fixture-only',
    storageSecret: 'x'.repeat(48),
  };
  try {
    assert.deepStrictEqual(validateSettings(base), base);
    for (const origin of [
      'http://a.example.com',
      'https://a.example.com/',
      'https://identity.example.com:4443',
    ]) {
      assert.throws((): void => {
        validateSettings({ ...base, origin });
      });
    }
    assert.throws((): void => {
      validateSettings({ ...base, issuer: base.issuer + '?untrusted=1' });
    });
    process.env.LOCAL_IDENTITY_TEST = '1';
    const local = {
      ...base,
      origin: 'http://app-a.localhost:3001',
      issuer: 'http://localhost:3000/api/auth',
    };
    assert.deepStrictEqual(validateSettings(local), local);
    assert.throws((): void => {
      validateSettings({ ...local, origin: 'http://app-b.localhost:3001' });
    });
  } finally {
    if (old === undefined) delete process.env.LOCAL_IDENTITY_TEST;
    else process.env.LOCAL_IDENTITY_TEST = old;
  }
});
