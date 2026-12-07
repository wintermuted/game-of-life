CREATE TABLE boards (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES app_users(id),
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX boards_owner_updated ON boards (user_id, updated_at DESC, id);
GRANT SELECT, INSERT ON boards TO life_runtime;
GRANT UPDATE (snapshot, revision, updated_at) ON boards TO life_runtime;
