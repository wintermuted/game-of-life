import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { CompactEncrypt, compactDecrypt } from 'jose';
import type { Pool, PoolClient } from 'pg';
import { digest, type Settings } from './config.js';
import { accountBinding, lockAccount, CLEANUP_RETENTION_MS } from './account-cleanup.js';

/** A pending OIDC sign-in or sign-out, kept encrypted until the provider redirects back. */
export interface Transaction {
  /** Whether the flow signs the user in or out. */
  purpose: 'login' | 'logout';
  /** The OAuth `state` value that the provider must return. */
  state: string;
  /** The OIDC `nonce` that the ID token must contain. */
  nonce: string;
  /** The PKCE code verifier. */
  verifier: string;
  /** The app path to return to after the flow. */
  returnPath: '/';
  /** When the transaction expires, in milliseconds since the epoch, at most 10 minutes ahead. */
  expires: number;
}
/** A signed-in browser session, stored encrypted in the `app_sessions` table. */
export interface Session {
  /** The opaque session ID from the session cookie. Only its hash is stored as the row key. */
  id: string;
  /** The app user's ID, set by {@link Store.save}. */
  userId: string;
  /** The identity issuer that signed the user in. */
  issuer: string;
  /** The user's subject identifier at the issuer. */
  subject: string;
  /** The user's preferred username. Not set when the provider didn't send one. */
  username?: string;
  /** The provider session ID, used to sign out every app session of a provider session. */
  sid: string;
  /** The opaque access token for introspection and session lifecycle calls. */
  accessToken: string;
  /** When the session expires, in milliseconds since the epoch. */
  expires: number;
  /** The CSRF token that requests from this session must send. */
  csrf: string;
}
/** Returns a new random opaque token: 32 random bytes as base64url. */
export function opaque(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Keeps OIDC transactions, app sessions, logout replay records and account cleanup records in
 * PostgreSQL, encrypting session and transaction data with a key derived from the storage secret.
 */
export class Store {
  private readonly key: Uint8Array;
  /**
   * Creates a store.
   *
   * @param db - The database pool.
   * @param config - The BFF's settings. Its storage secret derives the encryption key.
   */
  constructor(
    readonly db: Pool,
    readonly config: Settings,
  ) {
    this.key = createHash('sha256').update(config.storageSecret).digest();
  }
  /**
   * Encrypts a value as JSON with the store's key.
   *
   * @returns The value as a compact JWE.
   */
  async seal(value: unknown): Promise<string> {
    return new CompactEncrypt(new TextEncoder().encode(JSON.stringify(value)))
      .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
      .encrypt(this.key);
  }
  /**
   * Decrypts a value that {@link Store.seal} encrypted. The caller chooses the result type `T`;
   * it is not checked.
   *
   * @throws `Error` from the `jose` library if the value was not sealed with this key or was
   * changed.
   */
  async open<T>(value: string): Promise<T> {
    const result = await compactDecrypt(value, this.key, {
      keyManagementAlgorithms: ['dir'],
      contentEncryptionAlgorithms: ['A256GCM'],
    });
    return JSON.parse(new TextDecoder().decode(result.plaintext));
  }
  /**
   * Runs work in a database transaction, committing when it resolves and rolling back when it
   * rejects.
   *
   * @param work - The work to run, given the transaction's connection.
   * @returns The value `work` resolves to.
   */
  async atomic<T>(work: (connection: PoolClient) => Promise<T>): Promise<T> {
    const connection = await this.db.connect();
    try {
      await connection.query('BEGIN');
      const result = await work(connection);
      await connection.query('COMMIT');
      return result;
    } catch (error) {
      await connection.query('ROLLBACK');
      throw error;
    } finally {
      connection.release();
    }
  }
  /**
   * Takes an advisory lock on a provider session until the current transaction ends.
   *
   * @param connection - A connection inside an open transaction.
   * @param sid - The provider session ID.
   */
  async lock(connection: PoolClient, sid: string): Promise<void> {
    await connection.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
      JSON.stringify([this.config.issuer, this.config.clientId, sid]),
    ]);
  }
  /**
   * Stores a pending sign-in or sign-out, and deletes expired ones.
   *
   * @param id - The opaque ID from the flow cookie. Only its hash is stored.
   * @param data - The transaction, which is stored encrypted.
   * @throws `Error` if the transaction has expired or expires more than 10 minutes from now.
   * @throws `Error` if 1,000 unexpired transactions are already pending.
   */
  async transaction(id: string, data: Transaction): Promise<void> {
    if (data.expires <= Date.now() || data.expires > Date.now() + 600000) {
      throw new Error('Transaction lifetime exceeds ten minutes.');
    }
    await this.atomic(async (connection): Promise<void> => {
      await connection.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('life-transactions', 0))",
      );
      await connection.query('DELETE FROM oidc_transactions WHERE expires<$1', [Date.now()]);
      const count = await connection.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM oidc_transactions',
      );
      if (count.rows[0].count >= 1000) throw new Error('Login transaction capacity reached.');
      await connection.query('INSERT INTO oidc_transactions VALUES ($1,$2,$3)', [
        digest(id),
        await this.seal(data),
        data.expires,
      ]);
    });
  }
  /**
   * Deletes a pending transaction and returns it, so each one can only be used once.
   *
   * @param id - The opaque ID from the flow cookie.
   * @returns The transaction, or `undefined` if there is none or it has expired.
   */
  async consume(id: string): Promise<Transaction | undefined> {
    const result = await this.db.query<{ encrypted: string; expires: string }>(
      'DELETE FROM oidc_transactions WHERE id=$1 RETURNING encrypted,expires',
      [digest(id)],
    );
    const row = result.rows[0];
    return row && Number(row.expires) > Date.now()
      ? this.open<Transaction>(row.encrypted)
      : undefined;
  }
  /**
   * Returns the stored session for a session cookie, without checking it with the provider.
   *
   * @param id - The opaque ID from the session cookie.
   * @returns The session, or `undefined` if there is none for this issuer and client or it has
   * expired.
   */
  async get(id: string): Promise<Session | undefined> {
    const result = await this.db.query<{ encrypted: string }>(
      'SELECT encrypted FROM app_sessions WHERE id=$1 AND expires>$2 AND issuer=$3 AND client_id=$4',
      [digest(id), Date.now(), this.config.issuer, this.config.clientId],
    );
    return result.rows[0] ? this.open<Session>(result.rows[0].encrypted) : undefined;
  }
  /**
   * Stores a new session after sign-in, replacing the browser's previous session.
   *
   * Creates the app user on first sign-in and sets `session.userId` in place. Runs under the
   * account and provider session locks, so it can't race account cleanup or back-channel logout.
   *
   * @param session - The new session. Its `userId` is set.
   * @param previousId - The browser's previous session cookie value, or an empty string if none.
   * @param authority - Returns whether the provider session is still active. It is checked inside
   * the locks.
   * @returns `true` if the session was stored, `false` if the account was deleted within the
   * cleanup retention period or the provider session has ended.
   * @throws `Error` if the provider session was already signed out by back-channel logout.
   */
  async save(
    session: Session,
    previousId: string,
    authority: (session: Session) => Promise<boolean>,
  ): Promise<boolean> {
    const previous = await this.get(previousId);
    return this.atomic(async (connection): Promise<boolean> => {
      const binding = accountBinding(this.config, session.issuer, session.subject);
      await lockAccount(connection, binding);
      const deleted = await connection.query('SELECT 1 FROM account_cleanup WHERE binding=$1', [
        binding,
      ]);
      if (deleted.rowCount) return false;
      for (const sid of [...new Set([session.sid, ...(previous ? [previous.sid] : [])])].sort()) {
        await this.lock(connection, sid);
      }
      const revoked = await connection.query(
        'SELECT 1 FROM revoked_sids WHERE issuer=$1 AND client_id=$2 AND sid=$3',
        [session.issuer, this.config.clientId, session.sid],
      );
      if (revoked.rowCount) throw new Error('Provider session already revoked.');
      // Recheck inside the purge lock, not before waiting for another admission/cleanup.
      if (!(await authority(session))) return false;
      await connection.query(
        'INSERT INTO app_users VALUES ($1,$2,$3) ON CONFLICT (issuer,subject) DO NOTHING',
        [randomUUID(), session.issuer, session.subject],
      );
      const user = await connection.query<{ id: string }>(
        'SELECT id FROM app_users WHERE issuer=$1 AND subject=$2',
        [session.issuer, session.subject],
      );
      session.userId = user.rows[0].id;
      await connection.query('DELETE FROM app_sessions WHERE id=$1', [digest(previousId)]);
      await connection.query('INSERT INTO app_sessions VALUES ($1,$2,$3,$4,$5,$6,$7)', [
        digest(session.id),
        session.userId,
        session.issuer,
        this.config.clientId,
        session.sid,
        await this.seal(session),
        session.expires,
      ]);
      return true;
    });
  }
  /** Deletes a browser's session, if it still exists, under its provider session lock. */
  async remove(id: string): Promise<void> {
    const local = await this.get(id);
    if (!local) return;
    await this.atomic(async (connection): Promise<void> => {
      await this.lock(connection, local.sid);
      await connection.query('DELETE FROM app_sessions WHERE id=$1', [digest(id)]);
    });
  }
  /**
   * Loads a session for a request and checks it with the provider, under the account and provider
   * session locks.
   *
   * Deletes the session when `authority` rejects it, and stores it again when `authority` changed
   * its access token or expiry.
   *
   * @param id - The opaque ID from the session cookie.
   * @param authority - Returns whether the session may continue, and may renew its token in place.
   * @returns The current session, or `undefined` if there is none or it has ended.
   */
  async admit(
    id: string,
    authority: (session: Session) => Promise<boolean>,
  ): Promise<Session | undefined> {
    const local = await this.get(id);
    if (!local) return undefined;
    return this.atomic(async (connection): Promise<Session | undefined> => {
      await lockAccount(connection, accountBinding(this.config, local.issuer, local.subject));
      await this.lock(connection, local.sid);
      const row = await connection.query<{ encrypted: string }>(
        'SELECT encrypted FROM app_sessions WHERE id=$1 AND expires>$2 AND issuer=$3 AND client_id=$4',
        [digest(id), Date.now(), this.config.issuer, this.config.clientId],
      );
      if (!row.rowCount) return undefined;
      // Reload after taking the sid lock: another request may have rotated the token.
      const current = await this.open<Session>(row.rows[0].encrypted);
      const token = current.accessToken;
      const expires = current.expires;
      if (!(await authority(current))) {
        await connection.query('DELETE FROM app_sessions WHERE id=$1', [digest(id)]);
        return undefined;
      }
      if (current.accessToken !== token || current.expires !== expires) {
        await connection.query('DELETE FROM app_sessions WHERE id=$1', [digest(id)]);
        await connection.query('INSERT INTO app_sessions VALUES ($1,$2,$3,$4,$5,$6,$7)', [
          digest(id),
          current.userId,
          current.issuer,
          this.config.clientId,
          current.sid,
          await this.seal(current),
          current.expires,
        ]);
      }
      return current;
    });
  }
  /**
   * Applies a back-channel logout: revokes the provider session and deletes all of its app
   * sessions.
   *
   * @param jti - The logout token's ID, recorded to reject replays.
   * @param sid - The provider session ID to sign out.
   * @param expires - When to forget the token's ID, in milliseconds since the epoch.
   * @returns `true` if the logout was applied, `false` if the token was already used.
   */
  async logout(jti: string, sid: string, expires: number): Promise<boolean> {
    return this.atomic(async (connection): Promise<boolean> => {
      await this.lock(connection, sid);
      const result = await connection.query(
        'INSERT INTO logout_replay VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING jti',
        [this.config.issuer, this.config.clientId, jti, sid, expires],
      );
      if (!result.rowCount) return false;
      await connection.query(
        'INSERT INTO revoked_sids (issuer,client_id,sid) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
        [this.config.issuer, this.config.clientId, sid],
      );
      await connection.query(
        'DELETE FROM app_sessions WHERE issuer=$1 AND client_id=$2 AND sid=$3',
        [this.config.issuer, this.config.clientId, sid],
      );
      return true;
    });
  }
  /**
   * Deletes expired transactions, sessions, logout replay records and revoked sessions, and
   * cleanup records older than {@link CLEANUP_RETENTION_MS}.
   */
  async prune(): Promise<void> {
    await this.db.query('DELETE FROM oidc_transactions WHERE expires<$1', [Date.now()]);
    await this.db.query('DELETE FROM app_sessions WHERE expires<$1', [Date.now()]);
    await this.db.query('DELETE FROM logout_replay WHERE expires<$1', [Date.now()]);
    await this.db.query('DELETE FROM revoked_sids WHERE expires_at<clock_timestamp()');
    await this.db.query(
      "DELETE FROM account_cleanup WHERE completed_at<clock_timestamp()-($1::bigint * interval '1 millisecond')",
      [CLEANUP_RETENTION_MS],
    );
  }
}
