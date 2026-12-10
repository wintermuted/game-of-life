import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  cleanupRecovery,
  decryptRecovery,
  encryptRecovery,
  preserveErroredState,
  recoveryKey,
} from './recovery.mjs';

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = pair.publicKey.export({ type: 'spki', format: 'pem' });
const context = { source: 'a'.repeat(40), runId: '123' };
const bytes = Buffer.from('newest protected Terraform ownership state');

test('recovery requires public-only RSA before apply, rejecting private and non-RSA keys', () => {
  assert.equal(recoveryKey(pem).asymmetricKeyType, 'rsa');
  for (const invalid of [
    undefined,
    '',
    'not-a-key',
    pair.privateKey.export({ type: 'pkcs8', format: 'pem' }),
    generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).publicKey.export({
      type: 'spki',
      format: 'pem',
    }),
  ])
    assert.throws(() => recoveryKey(invalid));
});

test('recovery rejects undersized RSA key metadata without generating weak cryptographic material', (t) => {
  t.mock.method(crypto, 'createPublicKey', () => ({
    asymmetricKeyType: 'rsa',
    asymmetricKeyDetails: { modulusLength: 1024 },
  }));
  syncBuiltinESMExports();
  try {
    assert.throws(() => recoveryKey(pem), /at least 2048 bits/);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test('fresh AES-GCM keys/nonces and OAEP-SHA256 wrapping authenticate ciphertext and metadata offline', () => {
  const one = JSON.parse(encryptRecovery(bytes, recoveryKey(pem), context));
  const two = JSON.parse(encryptRecovery(bytes, recoveryKey(pem), context));
  assert.notEqual(one.nonce, two.nonce);
  assert.notEqual(one.wrappedKey, two.wrappedKey);
  assert.notEqual(one.ciphertext, two.ciphertext);
  assert.deepStrictEqual(decryptRecovery(one, pair.privateKey), bytes);
  assert.doesNotMatch(JSON.stringify(one), /newest protected/);
  for (const mutate of [
    (e) => {
      e.metadata.runId = '124';
    },
    (e) => {
      e.metadata.source = 'b'.repeat(40);
    },
    (e) => {
      e.ciphertext = Buffer.from('tampered').toString('base64');
    },
    (e) => {
      e.tag = Buffer.alloc(16).toString('base64');
    },
    (e) => {
      e.tag = Buffer.alloc(4).toString('base64');
    },
    (e) => {
      e.wrappedKey = Buffer.alloc(256).toString('base64');
    },
  ]) {
    const changed = structuredClone(one);
    mutate(changed);
    assert.throws(() => decryptRecovery(changed, pair.privateKey));
  }
});

test('failed transfer and fallback staging never delete the only latest local state', () => {
  const directory = mkdtempSync(join(tmpdir(), 'life-iac-'));
  const root = mkdtempSync(join(tmpdir(), 'life-recovery-test-'));
  const state = join(directory, 'errored.tfstate');
  writeFileSync(state, bytes);
  const recovery = {
    ...context,
    runnerTemp: join(root, 'missing-parent'),
    output: join(root, 'output'),
  };
  try {
    assert.throws(
      () =>
        preserveErroredState(
          directory,
          () => {
            throw new Error('R2 offline');
          },
          recoveryKey(pem),
          recovery,
        ),
      /staging failed/,
    );
    assert.equal(recovery.retainRecovery, true);
    assert.deepStrictEqual(readFileSync(state), bytes);
    recovery.runnerTemp = root;
    assert.throws(
      () =>
        preserveErroredState(
          directory,
          () => {
            throw new Error('R2 offline');
          },
          recoveryKey(pem),
          recovery,
        ),
      /Ciphertext fallback staged/,
    );
    const file = join(root, 'life-recovery-123-attempt-1.encrypted.json');
    assert.equal(existsSync(state), true);
    assert.deepStrictEqual(decryptRecovery(JSON.parse(readFileSync(file)), pair.privateKey), bytes);
    assert.throws(() => cleanupRecovery(root, file, { runnerTemp: root, runId: '123' }));
    assert.equal(existsSync(state), true);
    cleanupRecovery(directory, file, { runnerTemp: root, runId: '123' });
    assert.equal(existsSync(directory), false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test('offline recovery command writes exact authenticated state exclusively and cleanup requires upload success', () => {
  const root = mkdtempSync(join(tmpdir(), 'life-offline-recovery-test-'));
  const envelope = join(root, 'encrypted.json');
  const key = join(root, 'private.pem');
  const output = join(root, 'recovered.tfstate');
  const script = fileURLToPath(new URL('./recover.mjs', import.meta.url));
  const env = { ...process.env, GITHUB_ACTIONS: 'false' };
  try {
    writeFileSync(envelope, encryptRecovery(bytes, recoveryKey(pem), context));
    writeFileSync(key, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    const result = spawnSync(process.execPath, [script, envelope, key, output], {
      env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepStrictEqual(readFileSync(output), bytes);
    const repeated = spawnSync(process.execPath, [script, envelope, key, output], {
      env,
      encoding: 'utf8',
    });
    assert.equal(repeated.status, 1);
    assert.deepStrictEqual(readFileSync(output), bytes);
    const refusedCleanup = spawnSync(process.execPath, [script, 'cleanup'], {
      env: {
        ...env,
        GITHUB_ACTIONS: 'true',
        RECOVERY_UPLOAD_OUTCOME: 'failure',
        RECOVERY_DIRECTORY: root,
      },
      encoding: 'utf8',
    });
    assert.equal(refusedCleanup.status, 1);
    assert.equal(existsSync(output), true);
    assert.doesNotMatch(
      `${result.stdout}${result.stderr}${repeated.stderr}${refusedCleanup.stderr}`,
      /newest protected|PRIVATE KEY/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
