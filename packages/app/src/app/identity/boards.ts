import {
  requestAccountBoards,
  AccountBoardError,
  isAccountBoardRecord,
  isAccountBoardSummary,
  type AccountBoardRecord,
  type AccountBoardSnapshot,
  type AccountBoardSummary,
  type AccountBoardMutation,
} from '@game-of-life/api';
import { readSession, identityEnabled } from './session';

/**
 * Sends a board request for the signed-in account, checking the session
 * before and after so a result for another account is never returned.
 *
 * @param owner - The user id the boards belong to.
 * @param signal - Aborts the requests.
 * @param path - The board API path.
 * @param mutation - The write to send. Defaults to a read.
 * @param csrf - The CSRF token the caller last saw. When given, the request
 * fails if the session's token has changed since.
 * @returns The parsed response body, not yet validated.
 * @throws `AccountBoardError` `disabled` if hosted identity is off,
 * `session_ended` if no one is signed in, or `session_changed` if the
 * session's user or CSRF token doesn't match or changes during the request.
 */
async function request(
  owner: string,
  signal: AbortSignal,
  path: string,
  mutation?: AccountBoardMutation,
  csrf?: string,
): Promise<unknown> {
  if (!identityEnabled) throw new AccountBoardError('disabled');
  const before = await readSession(signal);
  if (!before.authenticated) throw new AccountBoardError('session_ended');
  if (before.userId !== owner || (csrf !== undefined && before.csrf !== csrf))
    throw new AccountBoardError('session_changed');
  const result = await requestAccountBoards(path, before.csrf, signal, mutation);
  // Do not apply an old account's result to the editor after a concurrent browser sign-in.
  const after = await readSession(signal);
  if (!after.authenticated || after.userId !== owner || after.csrf !== before.csrf)
    throw new AccountBoardError('session_changed');
  return result;
}
/**
 * Lists the boards saved to the signed-in account.
 *
 * @throws `AccountBoardError` `unavailable` if the response is malformed, and
 * disabled, session_ended or session_changed if the session checks fail.
 */
export async function listAccountBoards(
  owner: string,
  signal: AbortSignal,
  csrf?: string,
): Promise<AccountBoardSummary[]> {
  const result = await request(owner, signal, '/api/boards', undefined, csrf);
  if (!Array.isArray(result) || !result.every(isAccountBoardSummary))
    throw new AccountBoardError('unavailable');
  return result;
}
/**
 * Loads one board saved to the signed-in account.
 *
 * @throws `AccountBoardError` `unavailable` if the response is malformed, and
 * disabled, session_ended or session_changed if the session checks fail.
 */
export async function loadAccountBoard(
  owner: string,
  id: string,
  signal: AbortSignal,
  csrf?: string,
): Promise<AccountBoardRecord> {
  const result = await request(
    owner,
    signal,
    `/api/boards/${encodeURIComponent(id)}`,
    undefined,
    csrf,
  );
  if (!isAccountBoardRecord(result)) throw new AccountBoardError('unavailable');
  return result;
}
/**
 * Saves a board to the signed-in account, creating a new board or replacing
 * an existing one.
 *
 * @param owner - The user id the board belongs to.
 * @param snapshot - The board to save.
 * @param signal - Aborts the requests.
 * @param target - The saved board to replace, at the revision the caller last
 * saw. Defaults to creating a new board.
 * @param csrf - The CSRF token the caller last saw. Defaults to not checking.
 * @returns The saved board record.
 * @throws `AccountBoardError` `unavailable` if the response is malformed, and
 * disabled, session_ended or session_changed if the session checks fail.
 */
export async function saveAccountBoard(
  owner: string,
  snapshot: AccountBoardSnapshot,
  signal: AbortSignal,
  target?: AccountBoardSummary,
  csrf?: string,
): Promise<AccountBoardRecord> {
  const result = await request(
    owner,
    signal,
    target ? `/api/boards/${encodeURIComponent(target.id)}` : '/api/boards',
    {
      method: target ? 'PUT' : 'POST',
      snapshot,
      ...(target ? { revision: target.revision } : {}),
    },
    csrf,
  );
  if (!isAccountBoardRecord(result)) throw new AccountBoardError('unavailable');
  return result;
}

/**
 * Deletes a board saved to the signed-in account, at the revision the caller
 * last saw.
 *
 * @throws `AccountBoardError` `unavailable` if the server doesn't confirm the
 * deletion, and the session errors described for the shared request checks.
 */
export async function deleteAccountBoard(
  owner: string,
  target: AccountBoardSummary,
  signal: AbortSignal,
  csrf: string,
): Promise<void> {
  const result = await request(
    owner,
    signal,
    `/api/boards/${encodeURIComponent(target.id)}`,
    { method: 'DELETE', revision: target.revision },
    csrf,
  );
  if (!result || typeof result !== 'object' || !('deleted' in result) || result.deleted !== true)
    throw new AccountBoardError('unavailable');
}

/**
 * Imports a board from this browser into the signed-in account.
 *
 * @param owner - The user id the board belongs to.
 * @param snapshot - The board to import.
 * @param importKey - A key that identifies the local board, so importing it
 * again doesn't create a duplicate.
 * @param signal - Aborts the requests.
 * @param csrf - The CSRF token the caller last saw.
 * @returns The imported board record.
 * @throws `AccountBoardError` `unavailable` if the response is malformed, and
 * disabled, session_ended or session_changed if the session checks fail.
 */
export async function importAccountBoard(
  owner: string,
  snapshot: AccountBoardSnapshot,
  importKey: string,
  signal: AbortSignal,
  csrf: string,
): Promise<AccountBoardRecord> {
  const result = await request(
    owner,
    signal,
    '/api/boards/import',
    { method: 'POST', snapshot, importKey },
    csrf,
  );
  if (!isAccountBoardRecord(result)) throw new AccountBoardError('unavailable');
  return result;
}
