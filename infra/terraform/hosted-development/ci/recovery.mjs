import {
  constants,
  createCipheriv,
  createDecipheriv,
  createHash,
  createPublicKey,
  privateDecrypt,
  publicEncrypt,
  randomBytes,
} from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { Refusal } from './guards.mjs';

export function recoveryKey(pem) {
  if (typeof pem !== 'string' || !/^-----BEGIN (RSA )?PUBLIC KEY-----/.test(pem.trim()))
    throw new Refusal(
      'Apply requires TERRAFORM_RECOVERY_PUBLIC_KEY containing only an operator RSA public PEM.',
    );
  let key;
  try {
    key = createPublicKey(pem);
  } catch {
    throw new Refusal('TERRAFORM_RECOVERY_PUBLIC_KEY is not a valid RSA public key.');
  }
  if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength < 2048)
    throw new Refusal(
      'Recovery requires RSA with at least 2048 bits; keep its private key off CI.',
    );
  return key;
}

function fingerprint(key) {
  return createHash('sha256')
    .update(key.export({ type: 'spki', format: 'der' }))
    .digest('hex');
}

export function encryptRecovery(bytes, key, context) {
  const metadata = {
    version: 1,
    cipher: 'AES-256-GCM',
    wrapping: 'RSA-OAEP-SHA256',
    keyFingerprint: fingerprint(key),
    source: context.source,
    runId: context.runId,
    attempt: 1,
    filename: 'errored.tfstate',
  };
  const secret = randomBytes(32);
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secret, nonce);
  cipher.setAAD(Buffer.from(JSON.stringify(metadata)));
  const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
  const wrappedKey = publicEncrypt(
    {
      key,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    secret,
  );
  secret.fill(0);
  return JSON.stringify({
    metadata,
    nonce: nonce.toString('base64'),
    wrappedKey: wrappedKey.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  });
}

export function decryptRecovery(envelope, privateKey) {
  const { metadata } = envelope;
  const nonce = Buffer.from(envelope.nonce, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  if (
    metadata?.version !== 1 ||
    metadata.cipher !== 'AES-256-GCM' ||
    metadata.wrapping !== 'RSA-OAEP-SHA256' ||
    metadata.filename !== 'errored.tfstate' ||
    metadata.attempt !== 1 ||
    nonce.length !== 12 ||
    tag.length !== 16 ||
    !/^[a-f0-9]{40}$/.test(metadata.source) ||
    !/^[1-9]\d*$/.test(metadata.runId) ||
    metadata.keyFingerprint !== fingerprint(createPublicKey(privateKey))
  )
    throw new Refusal('Recovery envelope metadata or key fingerprint is invalid.');
  const secret = privateDecrypt(
    {
      key: privateKey,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    Buffer.from(envelope.wrappedKey, 'base64'),
  );
  try {
    const decipher = createDecipheriv('aes-256-gcm', secret, nonce);
    decipher.setAAD(Buffer.from(JSON.stringify(metadata)));
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final(),
    ]);
  } finally {
    secret.fill(0);
  }
}

export function preserveErroredState(directory, putObject, key, env) {
  const state = join(directory, 'errored.tfstate');
  if (!existsSync(state)) return;
  // Keep the entire private directory until a durable latest-state copy is acknowledged.
  env.retainRecovery = true;
  try {
    putObject(state);
    env.retainRecovery = false;
    return;
  } catch {
    try {
      const file = join(env.runnerTemp, `life-recovery-${env.runId}-attempt-1.encrypted.json`);
      writeFileSync(file, encryptRecovery(readFileSync(state), key, env), {
        flag: 'wx',
        mode: 0o600,
      });
      writeFileSync(env.output, `recovery_file=${file}\nrecovery_directory=${directory}\n`, {
        flag: 'a',
        mode: 0o600,
      });
    } catch {
      throw new Refusal(
        'CRITICAL: Private state recovery transfer and encrypted fallback staging failed. Local recovery retained only until runner disposal; stop and recover manually. Never rerun apply.',
      );
    }
    throw new Refusal(
      'CRITICAL: Latest errored.tfstate could not reach private R2. Ciphertext fallback staged for artifact upload; local recovery retained until upload succeeds. Verify artifact recovery, stop all applies and do not rerun.',
    );
  }
}

export function cleanupRecovery(directory, file, env) {
  const expectedFile = join(env.runnerTemp, `life-recovery-${env.runId}-attempt-1.encrypted.json`);
  if (
    !directory ||
    resolve(dirname(directory)) !== resolve(tmpdir()) ||
    !basename(directory).startsWith('life-iac-') ||
    resolve(file) !== resolve(expectedFile) ||
    !existsSync(file)
  )
    throw new Refusal('Recovery cleanup refused unexpected paths.');
  rmSync(directory, { recursive: true, force: true });
  rmSync(file);
}
