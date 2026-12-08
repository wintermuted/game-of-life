import { DEFAULT_RULES, isLiveCell, type GameRules, type LifeGrid } from '@game-of-life/core';

export interface AccountBoardSnapshot {
  title: string;
  grid: LifeGrid;
  rules: GameRules;
  rulesLocked: boolean;
}
export interface AccountBoardSummary {
  id: string;
  title: string;
  revision: number;
  updatedAt: string;
}
export interface AccountBoardRecord extends AccountBoardSnapshot, AccountBoardSummary {}
export type AccountBoardMutation =
  | {
      method: 'POST' | 'PUT';
      snapshot: AccountBoardSnapshot;
      revision?: number;
      importKey?: string;
    }
  | { method: 'DELETE'; revision: number };
export class AccountBoardError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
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
export function isAccountBoardRecord(value: unknown): value is AccountBoardRecord {
  return isAccountBoardSummary(value) && isAccountBoardSnapshot(value);
}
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
      const error: unknown = await response.json();
      if (object(error) && error.error === 'import_conflict')
        throw new AccountBoardError('import_conflict');
    }
    throw new AccountBoardError(codes[response.status] ?? 'unavailable');
  }
  return response.json();
}
