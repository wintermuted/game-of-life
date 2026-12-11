import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';

export interface LoginPasswords {
  admin: string;
  migration: string;
  runtime: string;
}

export function validatePasswords(passwords: LoginPasswords): void {
  if (
    !passwords.admin ||
    !/^[A-Za-z0-9_-]{43,128}$/.test(passwords.migration) ||
    !/^[A-Za-z0-9_-]{43,128}$/.test(passwords.runtime) ||
    new Set(Object.values(passwords)).size !== 3
  ) {
    throw new Error(
      'Use distinct vault-generated admin, migrator and runtime credentials; new passwords require 43-128 base64url characters.',
    );
  }
}

export function scramVerifier(password: string): string {
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(password)) {
    throw new Error('A vault-generated base64url database password is required.');
  }
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, 4096, 32, 'sha256');
  const clientKey = createHmac('sha256', salted).update('Client Key').digest();
  const storedKey = createHash('sha256').update(clientKey).digest('base64');
  const serverKey = createHmac('sha256', salted).update('Server Key').digest('base64');
  salted.fill(0);
  clientKey.fill(0);
  return `SCRAM-SHA-256$4096:${salt.toString('base64')}$${storedKey}:${serverKey}`;
}
