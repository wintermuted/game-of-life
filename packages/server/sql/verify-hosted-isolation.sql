-- Read-only role/CONNECT preflight; operator provides consumer_db and identity_db.
\set ON_ERROR_STOP on
SELECT current_database() = :'consumer_db'
  AND :'consumer_db' <> :'identity_db'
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
  AND NOT pg_has_role('identity_runtime', 'life_runtime', 'MEMBER')
  AND NOT pg_has_role('identity_runtime', 'life_migrator', 'MEMBER')
  AND NOT pg_has_role('identity_migrator', 'life_runtime', 'MEMBER')
  AND NOT pg_has_role('identity_migrator', 'life_migrator', 'MEMBER')
  AND has_database_privilege('life_runtime', :'consumer_db', 'CONNECT')
  AND has_database_privilege('life_migrator', :'consumer_db', 'CONNECT')
  AND NOT has_database_privilege('life_runtime', :'identity_db', 'CONNECT')
  AND NOT has_database_privilege('life_migrator', :'identity_db', 'CONNECT')
  AND NOT has_database_privilege('identity_runtime', :'consumer_db', 'CONNECT')
  AND NOT has_database_privilege('identity_migrator', :'consumer_db', 'CONNECT')
  AND NOT has_schema_privilege('life_runtime', 'public', 'CREATE') AS isolated \gset
\if :isolated
  \echo 'Role attributes and bidirectional database CONNECT isolation passed.'
\else
  DO $$ BEGIN
    RAISE EXCEPTION 'Database isolation failed. Do not initialize runtime credentials or deploy.';
  END $$;
\endif
