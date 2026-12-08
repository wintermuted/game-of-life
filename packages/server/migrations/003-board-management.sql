ALTER TABLE boards ADD COLUMN deleted_at timestamptz;
ALTER TABLE boards ADD COLUMN import_key text;
ALTER TABLE boards ADD COLUMN import_digest text;
ALTER TABLE boards ALTER COLUMN snapshot DROP NOT NULL;
ALTER TABLE boards ADD CONSTRAINT boards_content_state CHECK (
  (deleted_at IS NULL AND snapshot IS NOT NULL) OR
  (deleted_at IS NOT NULL AND snapshot IS NULL)
);
CREATE UNIQUE INDEX boards_owner_import ON boards (user_id, import_key)
  WHERE import_key IS NOT NULL;
GRANT INSERT (deleted_at, import_key, import_digest) ON boards TO life_runtime;
GRANT UPDATE (deleted_at) ON boards TO life_runtime;
