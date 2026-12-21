import { useEffect, useRef, useState } from 'react';
import { DEFAULT_RULES } from '@game-of-life/core';
import {
  AccountBoardError,
  getSavedBoards,
  isAccountBoardSnapshot,
  type AccountBoardSnapshot,
  type SavedBoardRecord,
} from '@game-of-life/api';
import { decodeBase64ToGrid } from '@game-of-life/util';
import { importAccountBoard } from '../../identity/boards';
import { type AccountBoardMessage, toAccountBoardMessage } from './accountBoardMessages';

/** A browser-saved board offered for import into a hosted account. */
export interface BoardImportItem {
  /** The board as saved in the browser. */
  source: SavedBoardRecord;
  /** Whether the user picked the board for import. */
  selected: boolean;
  /** The board converted for the account. Set once the import starts. */
  snapshot?: AccountBoardSnapshot;
  /**
   * The SHA-256 hex digest of the board's content, sent so retried imports
   * don't create copies. Set once the import starts.
   */
  key?: string;
  /** `notImported`, `imported`, or the error code of a failed import. */
  outcome: AccountBoardMessage;
}

/**
 * Converts a browser-saved board into an account snapshot and its
 * content-derived import key.
 *
 * @throws `AccountBoardError` with code `invalid_board` if the saved grid
 * can't be decoded or the snapshot is invalid.
 */
async function prepare(
  source: SavedBoardRecord,
): Promise<{ snapshot: AccountBoardSnapshot; key: string }> {
  const raw: unknown = JSON.parse(atob(source.hash));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new AccountBoardError('invalid_board');
  const grid = decodeBase64ToGrid(source.hash);
  const snapshot = {
    title: source.title,
    grid: grid ?? {},
    rules: source.rules ?? DEFAULT_RULES,
    rulesLocked: source.rulesLocked ?? true,
  };
  if (!grid || !isAccountBoardSnapshot(snapshot)) throw new AccountBoardError('invalid_board');
  // Content-addressed copies survive retries, reloads and storage-mode changes.
  const canonical = JSON.stringify(
    [source.boardId ?? source.hash, snapshot],
    (_key, value: unknown): unknown =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, (value as Record<string, unknown>)[key]]),
          )
        : value,
  );
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  const key = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
  return { snapshot: structuredClone(snapshot), key };
}

/**
 * Returns state and actions for importing browser-saved boards into the
 * signed-in user's hosted account.
 *
 * Imports run one board at a time, each timing out after 10 seconds, and
 * stop when the session ends, changes or the server is unavailable.
 *
 * @param owner - The signed-in user's id. Nothing runs while it is missing.
 * @param csrf - The session's CSRF token. Nothing runs while it is missing.
 * @param unverified - Whether the session can't be confirmed right now.
 * While `true`, actions do nothing and the current list is kept. Defaults
 * to `false`.
 * @returns The boards offered for import (`null` before browsing), whether
 * an import is running, a status or error code (empty when there is none),
 * and actions to read the browser's boards, toggle one by index and import
 * the selected ones.
 */
export function useBoardImports(
  owner?: string,
  csrf?: string,
  unverified = false,
): {
  items: BoardImportItem[] | null;
  pending: boolean;
  message: AccountBoardMessage | '';
  browse: () => void;
  toggle: (index: number) => void;
  start: () => Promise<void>;
} {
  const [items, setItems] = useState<BoardImportItem[] | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<AccountBoardMessage | ''>('');
  const request = useRef<AbortController | null>(null);
  const scope = unverified ? undefined : `${owner ?? ''}:${csrf ?? ''}`;
  const current = useRef(scope);
  const confirmed = useRef(scope);
  current.current = scope;
  useEffect(() => {
    request.current?.abort();
    request.current = null;
    setPending(false);
    // Unknown authority suspends a batch; only a confirmed session change discards it.
    if (scope === undefined || confirmed.current === scope) return;
    confirmed.current = scope;
    setItems(null);
    setMessage('');
  }, [scope]);
  useEffect(() => () => request.current?.abort(), []);

  function browse(): void {
    if (unverified || !owner || !csrf || request.current) return;
    try {
      setItems(
        getSavedBoards().map((source) => ({
          source: structuredClone(source),
          selected: false,
          outcome: 'notImported',
        })),
      );
      setMessage('');
    } catch {
      console.warn('Browser board list could not be read for import.');
      setMessage('local_unavailable');
    }
  }
  function toggle(index: number): void {
    if (unverified || request.current) return;
    setItems(
      (previous) =>
        previous?.map((item, position) =>
          position === index ? { ...item, selected: !item.selected } : item,
        ) ?? null,
    );
  }
  async function start(): Promise<void> {
    if (unverified || !owner || !csrf || !items || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setMessage('');
    const next = items.map((item) => ({ ...item }));
    try {
      for (const item of next) {
        if (!item.selected || item.outcome === 'imported') continue;
        if (controller.signal.aborted || current.current !== scope) break;
        try {
          let prepared: { snapshot: AccountBoardSnapshot; key: string };
          try {
            prepared =
              item.snapshot && item.key
                ? { snapshot: item.snapshot, key: item.key }
                : await prepare(item.source);
          } catch {
            throw new AccountBoardError('invalid_board');
          }
          Object.assign(item, prepared);
          if (controller.signal.aborted || current.current !== scope) break;
          setItems(next.map((entry) => ({ ...entry })));
          await importAccountBoard(
            owner,
            prepared.snapshot,
            prepared.key,
            AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
            csrf,
          );
          item.outcome = 'imported';
        } catch (error) {
          if (controller.signal.aborted || current.current !== scope) break;
          console.warn('Selected browser board import was not confirmed.');
          item.outcome =
            error instanceof AccountBoardError ? toAccountBoardMessage(error.code) : 'unavailable';
          if (['session_ended', 'session_changed', 'unavailable'].includes(item.outcome)) {
            setMessage('import_stopped');
            break;
          }
        }
        if (!controller.signal.aborted && current.current === scope)
          setItems(next.map((entry) => ({ ...entry })));
      }
    } finally {
      if (!controller.signal.aborted && current.current === scope)
        setItems(next.map((entry) => ({ ...entry })));
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }
  return { items, pending, message, browse, toggle, start };
}
