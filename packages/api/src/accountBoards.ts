import { DEFAULT_RULES, isLiveCell, type GameRules, type LifeGrid } from '@game-of-life/core';

/** The saved content of a board in a signed-in user's account. */
export interface AccountBoardSnapshot {
  /** The board's title. Must not be blank. */
  title: string;
  /** The board's live cells. */
  grid: LifeGrid;
  /** The rules the board plays by. */
  rules: GameRules;
  /** Whether the board's rules are locked against changes. */
  rulesLocked: boolean;
}
/** The listing details of a board in a signed-in user's account. */
export interface AccountBoardSummary {
  /** The board's UUID. */
  id: string;
  /** The board's title. */
  title: string;
  /** The board's version, a positive integer that callers send back to detect conflicting edits. */
  revision: number;
  /** When the board was last updated, as a date string that `Date.parse` accepts. */
  updatedAt: string;
}
/** A board in a signed-in user's account, with its listing details and content. */
export interface AccountBoardRecord extends AccountBoardSnapshot, AccountBoardSummary {}
/**
 * A change to send to the account boards API.
 *
 * `POST` creates a board and `PUT` replaces one, both from a snapshot. `DELETE` deletes a board
 * and needs the board's current `revision`.
 */
export type AccountBoardMutation =
  | {
      /** The HTTP method: `POST` to create a board or `PUT` to replace one. */
      method: 'POST' | 'PUT';
      /** The board content to save. */
      snapshot: AccountBoardSnapshot;
      /** The board revision the change is based on. When omitted, no revision is sent. */
      revision?: number;
      /** A key that identifies an import of a local board. When omitted, none is sent. */
      importKey?: string;
    }
  | { method: 'DELETE'; revision: number };
/** An account boards request that failed, with a code that says why. */
export class AccountBoardError extends Error {
  /**
   * Creates an error with a code as its message.
   *
   * @param code - Why the request failed, such as `session_ended`, `revision_conflict` or
   * `unavailable`.
   */
  constructor(readonly code: string) {
    super(code);
  }
}
/** Returns whether a value is an object that is not `null` or an array. */
function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
/**
 * Returns whether a value is a valid {@link AccountBoardSummary}: a UUID-shaped `id`, a non-blank
 * `title`, a positive integer `revision` and a parseable `updatedAt`.
 */
export function isAccountBoardSummary(value: unknown): value is AccountBoardSummary {
  return (
    object(value) &&
    typeof value.id === 'string' &&
    /^[0-9a-f-]{36}$/i.test(value.id) &&
    typeof value.title === 'string' &&
    Boolean(value.title.trim()) &&
    Number.isSafeInteger(value.revision) &&
    Number(value.revision) > 0 &&
    typeof value.updatedAt === 'string' &&
    Number.isFinite(Date.parse(value.updatedAt))
  );
}
/** Returns whether a value is both a valid summary and a valid snapshot of a board. */
export function isAccountBoardRecord(value: unknown): value is AccountBoardRecord {
  return isAccountBoardSummary(value) && isAccountBoardSnapshot(value);
}
/**
 * Returns whether a value is a valid {@link AccountBoardSnapshot}.
 *
 * The title must not be blank, every grid key must be an integer `"x,y"` coordinate with a hex
 * color cell, every rule in {@link DEFAULT_RULES} must be present, and any life-like profile must
 * only have neighbor counts from `0` to `8`.
 */
export function isAccountBoardSnapshot(value: unknown): value is AccountBoardSnapshot {
  if (!object(value) || typeof value.title !== 'string' || !value.title.trim()) return false;
  if (!object(value.grid) || typeof value.rulesLocked !== 'boolean' || !object(value.rules))
    return false;
  if (
    !Object.entries(value.grid).every(
      ([coordinate, cell]) =>
        /^-?(?:0|[1-9]\d*),-?(?:0|[1-9]\d*)$/.test(coordinate) &&
        coordinate.split(',').every((part) => Number.isSafeInteger(Number(part))) &&
        isLiveCell(cell),
    )
  )
    return false;
  const rules = value.rules;
  if (
    !Object.keys(DEFAULT_RULES).every((key) => {
      if (key === 'lifeLikeProfile') return true;
      const rule = rules[key];
      return (
        object(rule) &&
        typeof rule.id === 'string' &&
        typeof rule.name === 'string' &&
        typeof rule.description === 'string' &&
        typeof rule.enabled === 'boolean'
      );
    })
  )
    return false;
  const profile = rules.lifeLikeProfile;
  return (
    profile === undefined ||
    (object(profile) &&
      [profile.birth, profile.survival].every(
        (entries) =>
          Array.isArray(entries) &&
          entries.every((entry) => Number.isInteger(entry) && entry >= 0 && entry <= 8),
      ))
  );
}

/**
 * Sends a request to the account boards API with the user's cookies and CSRF token.
 *
 * @param path - The API URL to request.
 * @param csrf - The CSRF token to send in the `X-CSRF-Token` header.
 * @param signal - A signal that cancels the request.
 * @param mutation - The change to send. When omitted, sends a `GET` request.
 * @returns A promise of the response's parsed JSON body, which is not validated.
 * @throws `AccountBoardError` if the response status is not OK. Its code is `import_conflict`
 * for a `409` response whose JSON body has that error, `revision_conflict` for any other `409`
 * (including one whose body isn't JSON), a code for the status such as `session_ended` for `401`,
 * or `unavailable` for other statuses.
 */
export async function requestAccountBoards(
  path: string,
  csrf: string,
  signal: AbortSignal,
  mutation?: AccountBoardMutation,
): Promise<unknown> {
  const response = await fetch(path, {
    method: mutation?.method ?? 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'X-CSRF-Token': csrf,
      ...(mutation ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(mutation
      ? {
          body: JSON.stringify({
            ...(mutation.method !== 'DELETE'
              ? {
                  snapshot: {
                    title: mutation.snapshot.title,
                    grid: mutation.snapshot.grid,
                    rules: mutation.snapshot.rules,
                    rulesLocked: mutation.snapshot.rulesLocked,
                  },
                  ...('importKey' in mutation && mutation.importKey
                    ? { importKey: mutation.importKey }
                    : {}),
                }
              : {}),
            ...(mutation.revision ? { revision: mutation.revision } : {}),
          }),
        }
      : {}),
    signal,
  });
  if (!response.ok) {
    const codes: Record<number, string> = {
      400: 'invalid_board',
      401: 'session_ended',
      403: 'session_changed',
      404: 'board_not_found',
      409: 'revision_conflict',
      410: 'import_deleted',
      413: 'request_too_large',
    };
    if (response.status === 409) {
      const error: unknown = await response.json().catch((): undefined => undefined);
      if (object(error) && error.error === 'import_conflict')
        throw new AccountBoardError('import_conflict');
    }
    throw new AccountBoardError(codes[response.status] ?? 'unavailable');
  }
  return response.json();
}
