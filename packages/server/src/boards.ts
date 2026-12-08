import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import type { Session } from './store.js';

const ruleKeys = [
  'survival2',
  'survival3',
  'birth3',
  'birth6',
  'experimentalSpeciesCompetitionBirth',
  'experimentalSpeciesCompetitionDominantBirth',
  'experimentalSpeciesCompetitionTieBreakBirth',
  'death',
] as const;
interface Rule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}
export interface BoardSnapshot {
  title: string;
  grid: Record<string, string>;
  rules: Record<(typeof ruleKeys)[number], Rule> & {
    lifeLikeProfile?: { birth: number[]; survival: number[] };
  };
  rulesLocked: boolean;
}
export interface BoardRecord extends BoardSnapshot {
  id: string;
  revision: number;
  updatedAt: string;
}
interface BoardRow {
  id: string;
  snapshot: BoardSnapshot;
  revision: number;
  updatedAt: Date;
}
export class BoardRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}
function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
function exact(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}
function neighbors(value: unknown): value is number[] {
  return (
    Array.isArray(value) && value.every((item) => Number.isInteger(item) && item >= 0 && item <= 8)
  );
}
function rule(value: unknown): Rule {
  if (
    !object(value) ||
    !exact(value, ['id', 'name', 'description', 'enabled']) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.description !== 'string' ||
    typeof value.enabled !== 'boolean'
  )
    throw new BoardRequestError(400, 'invalid_board');
  return { id: value.id, name: value.name, description: value.description, enabled: value.enabled };
}
export function snapshot(value: unknown): BoardSnapshot {
  if (
    !object(value) ||
    !exact(value, ['title', 'grid', 'rules', 'rulesLocked']) ||
    typeof value.title !== 'string' ||
    !value.title.trim() ||
    typeof value.rulesLocked !== 'boolean' ||
    !object(value.grid) ||
    !object(value.rules)
  )
    throw new BoardRequestError(400, 'invalid_board');
  const grid: Record<string, string> = {};
  for (const [key, cell] of Object.entries(value.grid)) {
    const coordinates = key.split(',');
    if (
      !/^-?(?:0|[1-9]\d*),-?(?:0|[1-9]\d*)$/.test(key) ||
      !coordinates.every((coordinate) => Number.isSafeInteger(Number(coordinate))) ||
      typeof cell !== 'string' ||
      !/^#[0-9a-fA-F]{6}$/.test(cell)
    )
      throw new BoardRequestError(400, 'invalid_board');
    grid[key] = cell;
  }
  if (!exact(value.rules, [...ruleKeys, 'lifeLikeProfile']))
    throw new BoardRequestError(400, 'invalid_board');
  const rules: BoardSnapshot['rules'] = {
    survival2: rule(value.rules.survival2),
    survival3: rule(value.rules.survival3),
    birth3: rule(value.rules.birth3),
    birth6: rule(value.rules.birth6),
    experimentalSpeciesCompetitionBirth: rule(value.rules.experimentalSpeciesCompetitionBirth),
    experimentalSpeciesCompetitionDominantBirth: rule(
      value.rules.experimentalSpeciesCompetitionDominantBirth,
    ),
    experimentalSpeciesCompetitionTieBreakBirth: rule(
      value.rules.experimentalSpeciesCompetitionTieBreakBirth,
    ),
    death: rule(value.rules.death),
  };
  const profile = value.rules.lifeLikeProfile;
  if (
    profile !== undefined &&
    (!object(profile) ||
      !exact(profile, ['birth', 'survival']) ||
      !neighbors(profile.birth) ||
      !neighbors(profile.survival))
  )
    throw new BoardRequestError(400, 'invalid_board');
  if (object(profile) && neighbors(profile.birth) && neighbors(profile.survival)) {
    rules.lifeLikeProfile = { birth: [...profile.birth], survival: [...profile.survival] };
  }
  return { title: value.title.trim(), grid, rules, rulesLocked: value.rulesLocked };
}
function record(row: BoardRow): BoardRecord {
  return {
    ...row.snapshot,
    id: row.id,
    revision: row.revision,
    updatedAt: row.updatedAt.toISOString(),
  };
}
const columns = 'id,snapshot,revision,updated_at AS "updatedAt"';
export class BoardStore {
  constructor(readonly db: Pool) {}
  async list(userId: string): Promise<Omit<BoardRecord, 'grid' | 'rules' | 'rulesLocked'>[]> {
    const result = await this.db.query<{
      id: string;
      title: string;
      revision: number;
      updatedAt: Date;
    }>(
      `SELECT id,snapshot->>'title' AS title,revision,updated_at AS "updatedAt"
       FROM boards WHERE user_id=$1 AND deleted_at IS NULL ORDER BY updated_at DESC,id`,
      [userId],
    );
    return result.rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
  }
  async get(userId: string, id: string): Promise<BoardRecord> {
    const result = await this.db.query<BoardRow>(
      `SELECT ${columns} FROM boards WHERE user_id=$1 AND id=$2 AND deleted_at IS NULL`,
      [userId, id],
    );
    if (!result.rows[0]) throw new BoardRequestError(404, 'board_not_found');
    return record(result.rows[0]);
  }
  async save(
    userId: string,
    data: BoardSnapshot,
    id?: string,
    revision?: number,
  ): Promise<BoardRecord> {
    if (!id) {
      const result = await this.db.query<BoardRow>(
        `INSERT INTO boards (id,user_id,snapshot) VALUES ($1,$2,$3) RETURNING ${columns}`,
        [randomUUID(), userId, data],
      );
      return record(result.rows[0]);
    }
    const result = await this.db.query<BoardRow>(
      `UPDATE boards SET snapshot=$3,revision=revision+1,updated_at=clock_timestamp()
       WHERE user_id=$1 AND id=$2 AND revision=$4 AND deleted_at IS NULL RETURNING ${columns}`,
      [userId, id, data, revision],
    );
    if (result.rows[0]) return record(result.rows[0]);
    await this.get(userId, id);
    throw new BoardRequestError(409, 'revision_conflict');
  }
  async remove(userId: string, id: string, revision: number): Promise<{ deleted: true }> {
    const result = await this.db.query(
      `UPDATE boards SET snapshot=NULL,deleted_at=COALESCE(deleted_at,clock_timestamp())
       WHERE user_id=$1 AND id=$2 AND revision=$3 RETURNING id`,
      [userId, id, revision],
    );
    if (result.rowCount) return { deleted: true };
    await this.get(userId, id);
    throw new BoardRequestError(409, 'revision_conflict');
  }
  async import(userId: string, key: string, data: BoardSnapshot): Promise<BoardRecord> {
    const canonical = JSON.stringify(data, (_key, value: unknown): unknown =>
      object(value)
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, value[key]]),
          )
        : value,
    );
    const digest = createHash('sha256').update(canonical).digest('hex');
    const inserted = await this.db.query<BoardRow>(
      `INSERT INTO boards (id,user_id,snapshot,import_key,import_digest) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (user_id,import_key) WHERE import_key IS NOT NULL DO NOTHING
       RETURNING ${columns}`,
      [randomUUID(), userId, data, key, digest],
    );
    if (inserted.rows[0]) return record(inserted.rows[0]);
    const existing = await this.db.query<BoardRow & { deleted: boolean; digest: string }>(
      `SELECT ${columns},deleted_at IS NOT NULL AS deleted,import_digest AS digest
       FROM boards WHERE user_id=$1 AND import_key=$2`,
      [userId, key],
    );
    const row = existing.rows[0];
    if (!row || row.digest !== digest) throw new BoardRequestError(409, 'import_conflict');
    if (row.deleted) throw new BoardRequestError(410, 'import_deleted');
    return record(row);
  }
}

// Request safety boundary, not a board/cell quota: permits a 100k-cell colored snapshot
// with several-fold headroom while bounding buffering/JSON parsing on the local BFF.
export const MAX_BOARD_REQUEST_BYTES = 8 * 1024 * 1024;
async function readBody(request: IncomingMessage): Promise<unknown> {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new BoardRequestError(400, 'invalid_board');
  if (Number(request.headers['content-length']) > MAX_BOARD_REQUEST_BYTES)
    throw new BoardRequestError(413, 'request_too_large');
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += buffer.length;
    if (length > MAX_BOARD_REQUEST_BYTES) {
      request.resume();
      throw new BoardRequestError(413, 'request_too_large');
    }
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new BoardRequestError(400, 'invalid_board');
  }
}
export async function boardRequest(
  request: IncomingMessage,
  response: ServerResponse,
  origin: string,
  boards: BoardStore,
  admit: () => Promise<Session | undefined>,
): Promise<void> {
  const session = await admit();
  if (!session) throw new BoardRequestError(401, 'session_ended');
  if (
    request.headers['x-csrf-token'] !== session.csrf ||
    (['POST', 'PUT', 'DELETE'].includes(request.method ?? '') && request.headers.origin !== origin)
  )
    throw new BoardRequestError(403, 'session_changed');
  const path = new URL(request.url ?? '/', origin).pathname;
  const id = path.slice('/api/boards/'.length);
  const collection = path === '/api/boards';
  const importing = path === '/api/boards/import';
  if (
    !collection &&
    !importing &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw new BoardRequestError(404, 'board_not_found');
  let result: unknown;
  let status = 200;
  if (request.method === 'GET' && !importing) {
    result = collection ? await boards.list(session.userId) : await boards.get(session.userId, id);
  } else if (
    ((collection || importing) && request.method === 'POST') ||
    (!collection && !importing && ['PUT', 'DELETE'].includes(request.method ?? ''))
  ) {
    const data = await readBody(request);
    const deleting = request.method === 'DELETE';
    const keys = importing
      ? ['snapshot', 'importKey']
      : collection
        ? ['snapshot']
        : deleting
          ? ['revision']
          : ['snapshot', 'revision'];
    if (!object(data) || !exact(data, keys)) throw new BoardRequestError(400, 'invalid_board');
    if (
      !collection &&
      !importing &&
      (!Number.isSafeInteger(data.revision) || Number(data.revision) < 1)
    )
      throw new BoardRequestError(400, 'invalid_board');
    if (importing && (typeof data.importKey !== 'string' || !/^[a-f0-9]{64}$/.test(data.importKey)))
      throw new BoardRequestError(400, 'invalid_board');
    result = deleting
      ? await boards.remove(session.userId, id, Number(data.revision))
      : importing
        ? await boards.import(session.userId, String(data.importKey), snapshot(data.snapshot))
        : await boards.save(
            session.userId,
            snapshot(data.snapshot),
            collection ? undefined : id,
            collection ? undefined : Number(data.revision),
          );
    status = collection ? 201 : 200;
  } else {
    throw new BoardRequestError(405, 'method_not_allowed');
  }
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(result));
}
