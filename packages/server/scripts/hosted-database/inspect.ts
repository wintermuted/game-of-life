import type { Client } from 'pg';

/**
 * The observed state of the hosted database roles and migrations.
 *
 * `roles` describes `life_migrator` and `life_runtime`:
 *
 * - `absent`: neither role exists.
 * - `partial`: only one role exists.
 * - `nologin`: both roles exist without `LOGIN`.
 * - `enabled`: both roles exist with `LOGIN`.
 * - `mixed`: both roles exist and only one has `LOGIN`.
 */
export interface Inspection {
  /** The state of the `life_migrator` and `life_runtime` roles. */
  roles: 'absent' | 'partial' | 'nologin' | 'enabled' | 'mixed';
  /**
   * The state of the `public.schema_migrations` table. `present-unverified` means the table
   * exists but its contents have not been checked.
   */
  migrations: 'absent' | 'present-unverified';
}

/** Returns the state of the hosted database roles and migrations table, from catalog reads. */
export async function inspectDatabase(client: Client): Promise<Inspection> {
  const roles = await client.query<{ rolcanlogin: boolean }>(
    "SELECT rolcanlogin FROM pg_roles WHERE rolname IN ('life_migrator', 'life_runtime')",
  );
  const roleState =
    roles.rowCount === 0
      ? 'absent'
      : roles.rowCount !== 2
        ? 'partial'
        : roles.rows.every((row) => row.rolcanlogin === false)
          ? 'nologin'
          : roles.rows.every((row) => row.rolcanlogin === true)
            ? 'enabled'
            : 'mixed';
  const metadata = await client.query<{ present: boolean }>(
    "SELECT to_regclass('public.schema_migrations') IS NOT NULL AS present",
  );
  return {
    roles: roleState,
    migrations: metadata.rows[0].present ? 'present-unverified' : 'absent',
  };
}
