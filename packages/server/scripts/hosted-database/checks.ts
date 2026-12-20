import type { Client } from 'pg';

/** A row returned by the isolation query in {@link verifyIsolation}. */
interface IsolationRow {
  /** The name of the connected database. */
  database: string;
  /** The role the connection runs as. */
  actor: string;
  /** Whether every role, ownership and privilege isolation check passed. */
  safe: boolean;
}

/**
 * Checks that the connection is to the dedicated `game_of_life` database and that its roles are
 * isolated from the identity database and from each other.
 *
 * The check covers the attributes and memberships of `life_runtime` and `life_migrator`, the
 * database owner, the absence of identity roles and databases, and the database and `public`
 * schema privileges. It only reads catalog data.
 *
 * @param client - A connected client.
 * @param actor - The role the connection is expected to run as.
 * @param login - Whether `life_runtime` and `life_migrator` are expected to have `LOGIN`.
 * @throws `Error` if the database, the connected role or any isolation check differs.
 */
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

/** A row describing one relation in the `public` schema and the runtime role's access to it. */
interface TableRow {
  /** The relation name. */
  name: string;
  /** The role that owns the relation. */
  owner: string;
  /** The PostgreSQL `relkind` code, such as `r` for an ordinary table. */
  kind: string;
  /** The table privileges `life_runtime` holds, in a fixed order. */
  privileges: string[];
  /** Whether `life_runtime` holds any table privilege with grant option. */
  grant_options: boolean;
  /** Whether `PUBLIC` has any privilege on the relation. */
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

/**
 * Checks that the hosted database has exactly the reviewed migrations and that `life_runtime`
 * has exactly the reviewed table and column privileges.
 *
 * Every table in `public` must be an ordinary table owned by `life_migrator`, with no grant
 * options and no `PUBLIC` access. It only reads catalog data.
 *
 * @throws `Error` if the applied migrations are not exactly 1 to 4.
 * @throws `Error` if table ownership, kind or runtime table privileges differ.
 * @throws `Error` if runtime column privileges differ.
 */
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
