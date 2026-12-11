import type { Client } from 'pg';

interface IsolationRow {
  database: string;
  actor: string;
  safe: boolean;
}

export async function verifyIsolation(
  client: Client,
  actor: string,
  login: boolean,
): Promise<void> {
  const result = await client.query<IsolationRow>(
    `
    SELECT current_database() AS database, current_user AS actor,
      (SELECT count(*) = 2 AND bool_and(
        NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolinherit
        AND NOT rolreplication AND NOT rolbypassrls AND rolcanlogin = $1)
        FROM pg_roles WHERE rolname IN ('life_runtime', 'life_migrator'))
      AND NOT EXISTS (SELECT FROM pg_database WHERE datname = 'identity')
      AND NOT EXISTS (SELECT FROM pg_roles
        WHERE rolname IN ('identity_runtime', 'identity_migrator', 'identity_bootstrap'))
      AND NOT EXISTS (SELECT FROM pg_auth_members m
        JOIN pg_roles member_role ON member_role.oid = m.member
        JOIN pg_roles granted_role ON granted_role.oid = m.roleid
        WHERE member_role.rolname IN ('life_runtime', 'life_migrator')
          OR (granted_role.rolname IN ('life_runtime', 'life_migrator')
            AND member_role.rolname <> 'life_bootstrap'))
      AND (SELECT pg_get_userbyid(datdba) = 'life_bootstrap' FROM pg_database
        WHERE datname = current_database())
      AND NOT EXISTS (SELECT FROM pg_database d,
        LATERAL aclexplode(COALESCE(d.datacl, acldefault('d', d.datdba))) a
        WHERE d.datname = current_database() AND a.grantee = 0)
      AND has_database_privilege('life_runtime', current_database(), 'CONNECT')
      AND has_database_privilege('life_migrator', current_database(), 'CONNECT')
      AND NOT has_database_privilege('life_runtime', current_database(), 'CREATE,TEMP')
      AND NOT has_database_privilege('life_migrator', current_database(), 'CREATE,TEMP')
      AND has_schema_privilege('life_runtime', 'public', 'USAGE')
      AND NOT has_schema_privilege('life_runtime', 'public', 'CREATE')
      AND has_schema_privilege('life_migrator', 'public', 'USAGE')
      AND has_schema_privilege('life_migrator', 'public', 'CREATE')
      AND NOT EXISTS (SELECT FROM pg_namespace n,
        LATERAL aclexplode(COALESCE(n.nspacl, acldefault('n', n.nspowner))) a
        WHERE n.nspname = 'public' AND a.grantee = 0) AS safe
  `,
    [login],
  );
  const row = result.rows[0];
  if (row?.database !== 'game_of_life' || row.actor !== actor || row.safe !== true) {
    throw new Error(
      'Database identity, LOGIN state or dedicated-role isolation failed. Stop; do not adopt or repair automatically.',
    );
  }
}

interface TableRow {
  name: string;
  owner: string;
  kind: string;
  privileges: string[];
  grant_options: boolean;
  public_access: boolean;
}

const expectedGrants: Record<string, string[]> = {
  schema_migrations: ['SELECT'],
  app_users: ['SELECT', 'INSERT', 'DELETE'],
  oidc_transactions: ['SELECT', 'INSERT', 'DELETE'],
  app_sessions: ['SELECT', 'INSERT', 'DELETE'],
  logout_replay: ['SELECT', 'INSERT', 'DELETE'],
  revoked_sids: ['SELECT', 'INSERT', 'DELETE'],
  boards: ['SELECT', 'INSERT'],
  account_cleanup: ['SELECT', 'INSERT', 'DELETE'],
};

export async function verifyReadiness(client: Client): Promise<void> {
  const versions = await client.query<{ version: number }>(
    'SELECT version FROM public.schema_migrations ORDER BY version',
  );
  if (JSON.stringify(versions.rows.map((row) => row.version)) !== '[1,2,3,4]') {
    throw new Error('Hosted database must contain exactly migrations 1-4.');
  }
  const tables = await client.query<TableRow>(`
    SELECT c.relname AS name, pg_get_userbyid(c.relowner) AS owner, c.relkind AS kind,
      ARRAY(SELECT p FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
        WHERE has_table_privilege('life_runtime', c.oid, p)) AS privileges,
      EXISTS (SELECT FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
        WHERE has_table_privilege('life_runtime', c.oid, p || ' WITH GRANT OPTION')) AS grant_options,
      EXISTS (SELECT FROM aclexplode(c.relacl) acl WHERE acl.grantee = 0) AS public_access
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','f','S')
  `);
  if (
    tables.rows.length !== Object.keys(expectedGrants).length ||
    tables.rows.some(
      (table) =>
        table.owner !== 'life_migrator' ||
        table.kind !== 'r' ||
        table.grant_options ||
        table.public_access ||
        JSON.stringify(table.privileges) !== JSON.stringify(expectedGrants[table.name]),
    )
  ) {
    throw new Error('Hosted table ownership or runtime grants differ from reviewed migrations.');
  }
  const columns = await client.query<{
    table_name: string;
    name: string;
    privileges: string[];
    grant_options: boolean;
    public_access: boolean;
  }>(`
    SELECT c.relname AS table_name, a.attname AS name,
      ARRAY(SELECT p FROM unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) p
        WHERE has_column_privilege('life_runtime', a.attrelid, a.attnum, p)) AS privileges,
      EXISTS (SELECT FROM unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) p
        WHERE has_column_privilege('life_runtime', a.attrelid, a.attnum, p || ' WITH GRANT OPTION')) AS grant_options,
      EXISTS (SELECT FROM aclexplode(a.attacl) acl WHERE acl.grantee = 0) AS public_access
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
  `);
  if (
    columns.rows.some((column) => {
      const expected = ['SELECT', 'INSERT', 'UPDATE', 'REFERENCES'].filter(
        (privilege) =>
          expectedGrants[column.table_name]?.includes(privilege) ||
          (privilege === 'UPDATE' &&
            column.table_name === 'boards' &&
            ['deleted_at', 'revision', 'snapshot', 'updated_at'].includes(column.name)),
      );
      return (
        column.public_access ||
        column.grant_options ||
        JSON.stringify(column.privileges) !== JSON.stringify(expected)
      );
    })
  ) {
    throw new Error('Hosted runtime column grants differ from reviewed migrations.');
  }
}
