import {
  requestAccountBoards,
  AccountBoardError,
  isAccountBoardRecord,
  isAccountBoardSummary,
  type AccountBoardRecord,
  type AccountBoardSnapshot,
  type AccountBoardSummary,
} from '@game-of-life/api';
import { readSession, localIdentityEnabled } from './session';

async function request(
  owner: string,
  signal: AbortSignal,
  path: string,
  mutation?: { method: 'POST' | 'PUT'; snapshot: AccountBoardSnapshot; revision?: number },
): Promise<unknown> {
  if (!localIdentityEnabled) throw new AccountBoardError('disabled');
  const before = await readSession(signal);
  if (!before.authenticated) throw new AccountBoardError('session_ended');
  if (before.userId !== owner) throw new AccountBoardError('session_changed');
  const result = await requestAccountBoards(path, before.csrf, signal, mutation);
  // Do not apply an old account's result to the editor after a concurrent browser sign-in.
  const after = await readSession(signal);
  if (!after.authenticated || after.userId !== owner || after.csrf !== before.csrf)
    throw new AccountBoardError('session_changed');
  return result;
}
export async function listAccountBoards(
  owner: string,
  signal: AbortSignal,
): Promise<AccountBoardSummary[]> {
  const result = await request(owner, signal, '/api/boards');
  if (!Array.isArray(result) || !result.every(isAccountBoardSummary))
    throw new AccountBoardError('unavailable');
  return result;
}
export async function loadAccountBoard(
  owner: string,
  id: string,
  signal: AbortSignal,
): Promise<AccountBoardRecord> {
  const result = await request(owner, signal, `/api/boards/${encodeURIComponent(id)}`);
  if (!isAccountBoardRecord(result)) throw new AccountBoardError('unavailable');
  return result;
}
export async function saveAccountBoard(
  owner: string,
  snapshot: AccountBoardSnapshot,
  signal: AbortSignal,
  target?: AccountBoardSummary,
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
  );
  if (!isAccountBoardRecord(result)) throw new AccountBoardError('unavailable');
  return result;
}
