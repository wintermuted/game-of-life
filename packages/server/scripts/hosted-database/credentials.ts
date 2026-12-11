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
