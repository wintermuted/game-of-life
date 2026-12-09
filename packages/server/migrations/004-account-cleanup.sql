CREATE TABLE account_cleanup (
  operation_id uuid PRIMARY KEY,
  binding text NOT NULL CHECK (binding ~ '^[0-9a-f]{64}$'),
  completed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX account_cleanup_binding ON account_cleanup (binding);
CREATE INDEX account_cleanup_completed ON account_cleanup (completed_at);
GRANT SELECT, INSERT, DELETE ON account_cleanup TO life_runtime;
GRANT DELETE ON app_users TO life_runtime;
ALTER TABLE boards DROP CONSTRAINT boards_user_id_fkey;
ALTER TABLE boards ADD CONSTRAINT boards_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE;
ALTER TABLE app_sessions DROP CONSTRAINT app_sessions_user_id_fkey;
ALTER TABLE app_sessions ADD CONSTRAINT app_sessions_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE;

-- A callback/opaque token expires long before this bounded replay window.
ALTER TABLE revoked_sids ADD COLUMN expires_at timestamptz NOT NULL
  DEFAULT (clock_timestamp() + interval '30 days');
CREATE INDEX revoked_sids_expires ON revoked_sids (expires_at);
