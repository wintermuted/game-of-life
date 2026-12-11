-- Operator only, after approved isolated consumer database creation.
-- Connect as that database's bootstrap owner and provide -v consumer_db=<actual-name>.
-- Passwords are deliberately absent; initialize independent credentials through the operator/vault.
\set ON_ERROR_STOP on
SELECT current_database() = :'consumer_db'
  AND current_database() NOT IN ('identity', 'postgres', 'template0', 'template1') AS correct_database \gset
\if :correct_database
\else
  DO $$ BEGIN
    RAISE EXCEPTION 'Refusing bootstrap outside the explicit isolated consumer database.';
  END $$;
\endif
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('life-migrations', 0));
DO $$ BEGIN
  IF EXISTS (
    SELECT FROM pg_depend d JOIN pg_namespace n ON n.oid = d.refobjid
    WHERE d.refclassid = 'pg_namespace'::regclass AND n.nspname = 'public'
      AND d.classid <> 'pg_default_acl'::regclass
  ) THEN
    RAISE EXCEPTION 'Refusing bootstrap into a nonempty consumer schema; reconcile partial setup.';
  END IF;
END $$;
CREATE ROLE life_migrator NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
CREATE ROLE life_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
REVOKE ALL ON DATABASE :"consumer_db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"consumer_db" TO life_migrator, life_runtime;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO life_migrator;
GRANT USAGE ON SCHEMA public TO life_runtime;
\ir verify-hosted-isolation.sql
COMMIT;
