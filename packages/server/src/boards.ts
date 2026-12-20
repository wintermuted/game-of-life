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
/** One rule toggle of a board, as the app stores it. */
interface Rule {
  /** The rule's identifier. */
  id: string;
  /** The rule's display name. */
  name: string;
  /** The rule's display description. */
  description: string;
  /** Whether the rule is applied. */
  enabled: boolean;
}
/** The user-editable content of a saved board. */
export interface BoardSnapshot {
  /** The board's title, trimmed and never empty. */
  title: string;
  /** The live cells, mapping `"x,y"` integer coordinates to a `#rrggbb` color. */
  grid: Record<string, string>;
  /**
   * The board's rule toggles by key, and an optional life-like profile with the neighbor counts
   * (0 to 8) that cause birth and survival.
   */
  rules: Record<(typeof ruleKeys)[number], Rule> & {
    lifeLikeProfile?: { birth: number[]; survival: number[] };
  };
  /** Whether the board's rules are locked against changes. */
  rulesLocked: boolean;
}
/** A saved board, with its identity and version. */
export interface BoardRecord extends BoardSnapshot {
  /** The board's UUID. */
  id: string;
  /** The board's revision, starting at `1` and increased by each update. */
  revision: number;
  /** When the board was last saved, as an ISO 8601 timestamp. */
  updatedAt: string;
}
/** A board row as read from the `boards` table. */
interface BoardRow {
  /** The board's UUID. */
  id: string;
  /** The board's content. */
  snapshot: BoardSnapshot;
  /** The board's revision. */
  revision: number;
  /** When the board was last saved. */
  updatedAt: Date;
}
/** A rejected board request, with the HTTP status and error code to answer it with. */
export class BoardRequestError extends Error {
  /**
   * Creates a board error.
   *
   * @param status - The HTTP status code to send, such as `400`, `404` or `409`.
   * @param code - The error code sent to the client and used as the message, such as
   * `invalid_board` or `revision_conflict`.
   */
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}
/** Returns whether a value is a plain object rather than `null`, an array or a primitive. */
function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
/** Returns whether an object has no keys outside an allowed list. Missing keys are allowed. */
function exact(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}
/** Returns whether a value is an array of neighbor counts, each an integer from 0 to 8. */
function neighbors(value: unknown): value is number[] {
  return (
    Array.isArray(value) && value.every((item) => Number.isInteger(item) && item >= 0 && item <= 8)
  );
}
/**
 * Validates a rule toggle from a request body.
 *
 * @returns A copy of the rule with only its known fields.
 * @throws `BoardRequestError` with status `400` and code `invalid_board` if the rule is invalid.
 */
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
/**
 * Validates and normalizes a board snapshot from a request body.
 *
 * @param value - The untrusted snapshot.
 * @returns A copy with only known fields and a trimmed title.
 * @throws `BoardRequestError` with status `400` and code `invalid_board` if any field is missing,
 * unknown or invalid, such as a non-integer cell coordinate or a color that is not `#rrggbb`.
 */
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
/** Returns the API form of a board row, with its timestamp as an ISO 8601 string. */
function record(row: BoardRow): BoardRecord {
  return {
    ...row.snapshot,
    id: row.id,
    revision: row.revision,
    updatedAt: row.updatedAt.toISOString(),
  };
}
const columns = 'id,snapshot,revision,updated_at AS "updatedAt"';
/** Reads and writes a user's saved boards in PostgreSQL. Deleted boards are kept as tombstones. */
export class BoardStore {
  /**
   * Creates a board store.
   *
   * @param db - The database pool that holds the `boards` table.
   */
  constructor(readonly db: Pool) {}
  /** Returns a user's boards without their content, most recently saved first. */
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
  /**
   * Returns one of a user's boards.
   *
   * @throws `BoardRequestError` with status `404` if the user has no such board, or it was deleted.
   */
  async get(userId: string, id: string): Promise<BoardRecord> {
    const result = await this.db.query<BoardRow>(
      `SELECT ${columns} FROM boards WHERE user_id=$1 AND id=$2 AND deleted_at IS NULL`,
      [userId, id],
    );
    if (!result.rows[0]) throw new BoardRequestError(404, 'board_not_found');
    return record(result.rows[0]);
  }
  /**
   * Creates a board, or updates one if its revision is current.
   *
   * @param userId - The owner's app user ID.
   * @param data - The validated board content.
   * @param id - The board to update. Leave it out to create a board with a new UUID.
   * @param revision - The revision the client last saw, required when `id` is given.
   * @returns The saved board, with its revision increased when it was updated.
   * @throws `BoardRequestError` with status `404` if the board to update doesn't exist or was
   * deleted.
   * @throws `BoardRequestError` with status `409` and code `revision_conflict` if `revision` is not
   * the board's current revision.
   */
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
  /**
   * Deletes a board's content and marks it deleted, if its revision is current.
   *
   * Deleting a deleted board again with the same revision succeeds.
   *
   * @param userId - The owner's app user ID.
   * @param id - The board to delete.
   * @param revision - The revision the client last saw.
   * @throws `BoardRequestError` with status `404` if the board doesn't exist or `revision` doesn't
   * match a board that is already deleted.
   * @throws `BoardRequestError` with status `409` and code `revision_conflict` if `revision` is not
   * the board's current revision.
   */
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
  /**
   * Creates a board from a local board the user imports, once per import key.
   *
   * Repeating an import with the same key and content returns the board it created.
   *
   * @param userId - The owner's app user ID.
   * @param key - The client's key for the imported board, as 64 lowercase hex characters.
   * @param data - The validated board content.
   * @returns The board the import created.
   * @throws `BoardRequestError` with status `409` and code `import_conflict` if the key was already
   * used with different content.
   * @throws `BoardRequestError` with status `410` and code `import_deleted` if the board this key
   * created was deleted.
   */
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

/**
 * The largest board request body accepted, in bytes (8 MiB).
 *
 * This is a request safety boundary, not a board or cell quota: it permits a 100k-cell colored
 * snapshot with several-fold headroom while bounding buffering and JSON parsing on the local BFF.
 */
export const MAX_BOARD_REQUEST_BYTES = 8 * 1024 * 1024;
/**
 * Reads and parses a board request's JSON body.
 *
 * @throws `BoardRequestError` with status `400` and code `invalid_board` if the body is not JSON.
 * @throws `BoardRequestError` with status `413` and code `request_too_large` if the body is larger
 * than {@link MAX_BOARD_REQUEST_BYTES}.
 */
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
/**
 * Handles a request under `/api/boards` for the signed-in user, and answers it with JSON.
 *
 * Every request needs an `X-CSRF-Token` header that matches the session, and `POST`, `PUT` and
 * `DELETE` also need a same-origin `Origin` header. The routes are:
 *
 * - `GET /api/boards`: lists the user's boards.
 * - `POST /api/boards` with `{ snapshot }`: creates a board and answers `201`.
 * - `POST /api/boards/import` with `{ snapshot, importKey }`: imports a local board.
 * - `GET /api/boards/:id`: returns a board.
 * - `PUT /api/boards/:id` with `{ snapshot, revision }`: updates a board.
 * - `DELETE /api/boards/:id` with `{ revision }`: deletes a board.
 *
 * @param request - The incoming request.
 * @param response - The response to answer on success.
 * @param origin - The app's origin, which mutating requests must come from.
 * @param boards - The store that holds the boards.
 * @param admit - Returns the signed-in user's session, or `undefined` if there is none.
 * @throws `BoardRequestError` with status `401` and code `session_ended` if there is no session.
 * @throws `BoardRequestError` with status `403` and code `session_changed` if the CSRF token or
 * origin doesn't match.
 * @throws `BoardRequestError` with status `404` and code `board_not_found` if the path doesn't name
 * a board UUID.
 * @throws `BoardRequestError` with status `400` and code `invalid_board` if the body is invalid.
 * @throws `BoardRequestError` with status `405` and code `method_not_allowed` for other methods.
 */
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
