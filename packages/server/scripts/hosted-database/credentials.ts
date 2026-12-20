/** The passwords used to enable `LOGIN` on the hosted database roles. */
export interface LoginPasswords {
  /** The password of the existing `life_bootstrap` admin role. */
  admin: string;
  /** The new password for the `life_migrator` role. */
  migration: string;
  /** The new password for the `life_runtime` role. */
  runtime: string;
}

/**
 * Checks that the passwords are present, distinct and, for the new role passwords, 43 to 128
 * base64url characters.
 *
 * @throws `Error` if the admin password is empty, a new password has the wrong format or any
 * two passwords are equal.
 */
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
