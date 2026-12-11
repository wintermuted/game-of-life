import type { Client } from 'pg';

export interface Inspection {
  roles: 'absent' | 'partial' | 'nologin' | 'enabled' | 'mixed';
  migrations: 'absent' | 'present-unverified';
}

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
