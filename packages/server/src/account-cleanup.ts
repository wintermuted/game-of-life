import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PoolClient } from 'pg';
import type { Settings } from './config.js';
import type { Store } from './store.js';

interface CleanupRequest {
  version: 1;
  operationId: string;
  issuer: string;
  subject: string;
  requestedAt: string;
}
export class CleanupRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export const CLEANUP_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export async function cleanupSecret(
  file: string | undefined,
  value?: string,
): Promise<string | undefined> {
  if (file && value !== undefined) throw new Error('Configure only one cleanup credential source.');
  if (!file && value === undefined) return undefined;
  const secret = file ? (await readFile(file, 'utf8')).trim() : value;
  if (
    typeof secret !== 'string' ||
    !/^[A-Za-z0-9_-]{43,}$/.test(secret) ||
    Buffer.from(secret, 'base64url').length < 32
  )
    throw new Error('Cleanup bearer must contain at least 32 random bytes encoded as base64url.');
  return secret;
}
export function accountBinding(config: Settings, issuer: string, subject: string): string {
  return createHmac('sha256', config.storageSecret)
    .update(JSON.stringify(['life-account-cleanup-v1', config.clientId, issuer, subject]))
    .digest('hex');
}
export async function lockAccount(connection: PoolClient, binding: string): Promise<void> {
  await connection.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [binding]);
}
function parse(value: unknown, issuer: string): CleanupRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new CleanupRequestError(400, 'Invalid cleanup request.');
  const fields = value as Record<string, unknown>;
  if (
    Object.keys(fields).length !== 5 ||
    Object.keys(fields).some(
      (key) => !['version', 'operationId', 'issuer', 'subject', 'requestedAt'].includes(key),
    ) ||
    fields.version !== 1 ||
    fields.issuer !== issuer ||
    typeof fields.operationId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      fields.operationId,
    ) ||
    typeof fields.subject !== 'string' ||
    !fields.subject ||
    fields.subject.length > 512 ||
    fields.subject.includes('\0') ||
    typeof fields.requestedAt !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(fields.requestedAt) ||
    !Number.isFinite(Date.parse(fields.requestedAt)) ||
    new Date(fields.requestedAt).toISOString() !== fields.requestedAt
  )
    throw new CleanupRequestError(400, 'Invalid cleanup binding or schema.');
  return {
    version: 1,
    operationId: fields.operationId.toLowerCase(),
    issuer,
    subject: fields.subject,
    requestedAt: fields.requestedAt,
  };
}
export async function cleanupAccount(store: Store, value: unknown): Promise<string> {
  const request = parse(value, store.config.issuer);
  const binding = accountBinding(store.config, request.issuer, request.subject);
  return store.atomic(async (connection): Promise<string> => {
    await connection.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `life-cleanup-operation:${request.operationId}`,
    ]);
    await lockAccount(connection, binding);
    const previous = await connection.query<{ binding: string }>(
      'SELECT binding FROM account_cleanup WHERE operation_id=$1',
      [request.operationId],
    );
    if (previous.rows[0]) {
      if (previous.rows[0].binding !== binding)
        throw new CleanupRequestError(409, 'Cleanup operation binding conflict.');
      return request.operationId;
    }
    // Cascading foreign keys and the account lock serialize late board writes and logins.
    await connection.query(
      `DELETE FROM logout_replay WHERE issuer=$1 AND sid IN
       (SELECT sid FROM app_sessions WHERE issuer=$1 AND user_id IN
        (SELECT id FROM app_users WHERE issuer=$1 AND subject=$2))`,
      [request.issuer, request.subject],
    );
    await connection.query(
      `DELETE FROM revoked_sids WHERE issuer=$1 AND sid IN
       (SELECT sid FROM app_sessions WHERE issuer=$1 AND user_id IN
        (SELECT id FROM app_users WHERE issuer=$1 AND subject=$2))`,
      [request.issuer, request.subject],
    );
    await connection.query('DELETE FROM app_users WHERE issuer=$1 AND subject=$2', [
      request.issuer,
      request.subject,
    ]);
    await connection.query('INSERT INTO account_cleanup (operation_id,binding) VALUES ($1,$2)', [
      request.operationId,
      binding,
    ]);
    return request.operationId;
  });
}
export async function cleanupRequest(
  request: IncomingMessage,
  response: ServerResponse,
  store: Store,
  secret: string | undefined,
): Promise<void> {
  if (!secret) throw new CleanupRequestError(503, 'Account cleanup is not enrolled.');
  const supplied = request.headers.authorization ?? '';
  const hash = (value: string): Buffer => createHash('sha256').update(value).digest();
  if (!timingSafeEqual(hash(supplied), hash(`Bearer ${secret}`)))
    throw new CleanupRequestError(401, 'Cleanup authentication required.');
  if (request.method !== 'POST') throw new CleanupRequestError(405, 'Cleanup requires POST.');
  if (request.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new CleanupRequestError(400, 'Cleanup requires JSON.');
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += buffer.length;
    if (length > 4096) {
      request.resume();
      throw new CleanupRequestError(400, 'Cleanup request exceeds 4 KB.');
    }
    chunks.push(buffer);
  }
  let value: unknown;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new CleanupRequestError(400, 'Invalid cleanup JSON.');
  }
  const operationId = await cleanupAccount(store, value);
  response.writeHead(200, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ version: 1, operationId, status: 'completed' }));
}

// Both public BFF and private TLS ingress must preserve permanent/transient outcomes.
export async function cleanupEndpoint(
  request: IncomingMessage,
  response: ServerResponse,
  store: Store,
  secret: string | undefined,
): Promise<void> {
  try {
    await cleanupRequest(request, response, store, secret);
  } catch (error) {
    const status = error instanceof CleanupRequestError ? error.status : 503;
    console.warn('Account cleanup rejected or unavailable.', { status });
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify({
        error:
          error instanceof CleanupRequestError
            ? error.message
            : 'Account cleanup unavailable; retry.',
      }),
    );
  }
}
