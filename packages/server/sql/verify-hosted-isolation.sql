-- Read-only dedicated-project preflight; operator provides consumer_db.
\set ON_ERROR_STOP on
SELECT current_database() = :'consumer_db'
  AND current_database() NOT IN ('identity', 'postgres', 'template0', 'template1')
  AND NOT EXISTS (SELECT FROM pg_database WHERE datname = 'identity')
  AND NOT EXISTS (
    SELECT FROM pg_roles WHERE rolname IN ('identity_runtime', 'identity_migrator', 'identity_bootstrap')
  )
  AND NOT EXISTS (
    SELECT FROM pg_roles WHERE rolname IN ('life_runtime', 'life_migrator')
      AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolbypassrls)
  )
  AND (SELECT count(*) = 2 FROM pg_roles WHERE rolname IN ('life_runtime', 'life_migrator'))
  AND NOT EXISTS (
    SELECT FROM pg_auth_members membership
      JOIN pg_roles member_role ON member_role.oid = membership.member
      WHERE member_role.rolname IN ('life_runtime', 'life_migrator')
  )
  AND NOT pg_has_role('life_runtime', 'life_migrator', 'MEMBER')
  AND NOT pg_has_role('life_migrator', 'life_runtime', 'MEMBER')
  AND has_database_privilege('life_runtime', :'consumer_db', 'CONNECT')
  AND has_database_privilege('life_migrator', :'consumer_db', 'CONNECT')
  AND NOT EXISTS (
    SELECT FROM pg_database db,
      LATERAL aclexplode(COALESCE(db.datacl, acldefault('d', db.datdba))) acl
      WHERE db.datname = current_database() AND acl.grantee = 0
        AND acl.privilege_type = 'CONNECT'
  )
  AND NOT has_database_privilege('life_runtime', :'consumer_db', 'CREATE,TEMP')
  AND NOT has_database_privilege('life_migrator', :'consumer_db', 'CREATE,TEMP')
  AND has_schema_privilege('life_migrator', 'public', 'USAGE')
  AND has_schema_privilege('life_migrator', 'public', 'CREATE')
  AND has_schema_privilege('life_runtime', 'public', 'USAGE')
  AND NOT has_schema_privilege('life_runtime', 'public', 'CREATE')
  AND NOT EXISTS (
    SELECT FROM pg_namespace n,
      LATERAL aclexplode(COALESCE(n.nspacl, acldefault('n', n.nspowner))) acl
      WHERE n.nspname = 'public' AND acl.grantee = 0
  ) AS isolated \gset
\if :isolated
  \echo 'Dedicated-project role attributes and local database privileges passed; cross-project authentication must be verified separately.'
\else
  DO $$ BEGIN
    RAISE EXCEPTION 'Database isolation failed. Do not initialize runtime credentials or deploy.';
  END $$;
\endif
