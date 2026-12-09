import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { CompactEncrypt, compactDecrypt } from 'jose';
import type { Pool, PoolClient } from 'pg';
import { digest, type Settings } from './config.js';
import { accountBinding, lockAccount, CLEANUP_RETENTION_MS } from './account-cleanup.js';

export interface Transaction {
  purpose: 'login' | 'logout';
  state: string;
  nonce: string;
  verifier: string;
  returnPath: '/';
  expires: number;
}
export interface Session {
  id: string;
  userId: string;
  issuer: string;
  subject: string;
  username?: string;
  sid: string;
  accessToken: string;
  expires: number;
  csrf: string;
}
export function opaque(): string {
  return randomBytes(32).toString('base64url');
}

export class Store {
  private readonly key: Uint8Array;
  constructor(
    readonly db: Pool,
    readonly config: Settings,
  ) {
    this.key = createHash('sha256').update(config.storageSecret).digest();
  }
  async seal(value: unknown): Promise<string> {
    return new CompactEncrypt(new TextEncoder().encode(JSON.stringify(value)))
      .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
      .encrypt(this.key);
  }
  async open<T>(value: string): Promise<T> {
    const result = await compactDecrypt(value, this.key, {
      keyManagementAlgorithms: ['dir'],
      contentEncryptionAlgorithms: ['A256GCM'],
    });
    return JSON.parse(new TextDecoder().decode(result.plaintext));
  }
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
  async lock(connection: PoolClient, sid: string): Promise<void> {
    await connection.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
      JSON.stringify([this.config.issuer, this.config.clientId, sid]),
    ]);
  }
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
  async get(id: string): Promise<Session | undefined> {
    const result = await this.db.query<{ encrypted: string }>(
      'SELECT encrypted FROM app_sessions WHERE id=$1 AND expires>$2 AND issuer=$3 AND client_id=$4',
      [digest(id), Date.now(), this.config.issuer, this.config.clientId],
    );
    return result.rows[0] ? this.open<Session>(result.rows[0].encrypted) : undefined;
  }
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
  async remove(id: string): Promise<void> {
    const local = await this.get(id);
    if (!local) return;
    await this.atomic(async (connection): Promise<void> => {
      await this.lock(connection, local.sid);
      await connection.query('DELETE FROM app_sessions WHERE id=$1', [digest(id)]);
    });
  }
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
