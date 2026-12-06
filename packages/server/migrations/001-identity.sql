CREATE TABLE app_users (
  id text PRIMARY KEY,
  issuer text NOT NULL,
  subject text NOT NULL,
  UNIQUE (issuer, subject)
);
CREATE TABLE oidc_transactions (
  id text PRIMARY KEY,
  encrypted text NOT NULL,
  expires bigint NOT NULL
);
CREATE TABLE app_sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES app_users(id),
  issuer text NOT NULL,
  client_id text NOT NULL,
  sid text NOT NULL,
  encrypted text NOT NULL,
  expires bigint NOT NULL
);
CREATE INDEX app_sessions_sid ON app_sessions (issuer, client_id, sid);
CREATE TABLE logout_replay (
  issuer text NOT NULL,
  client_id text NOT NULL,
  jti text NOT NULL,
  sid text NOT NULL,
  expires bigint NOT NULL,
  PRIMARY KEY (issuer, client_id, jti)
);
-- A sid tombstone prevents late callbacks from recreating a logged-out session.
-- Retained for this bounded local milestone; retention needs a separate policy.
CREATE TABLE revoked_sids (
  issuer text NOT NULL,
  client_id text NOT NULL,
  sid text NOT NULL,
  PRIMARY KEY (issuer, client_id, sid)
);
GRANT SELECT, INSERT ON app_users TO life_runtime;
GRANT SELECT, INSERT, DELETE ON oidc_transactions, app_sessions, logout_replay, revoked_sids TO life_runtime;
