import { useEffect, useRef, useState } from 'react';
import {
  AccountBoardError,
  type AccountBoardRecord,
  type AccountBoardSnapshot,
  type AccountBoardSummary,
} from '@game-of-life/api';
import { useIdentity } from '../../identity/useIdentity';
import { type AccountBoardMessage, toAccountBoardMessage } from './accountBoardMessages';
import {
  deleteAccountBoard,
  listAccountBoards,
  loadAccountBoard,
  saveAccountBoard,
} from '../../identity/boards';
import type { Dispatch, SetStateAction } from 'react';

/** Hosted account board state and actions from {@link useAccountBoards}. */
export interface AccountBoardsState {
  /** The current hosted identity state. */
  identity: ReturnType<typeof useIdentity>;
  /** The signed-in user's id. `undefined` while signed out or pending. */
  owner?: string;
  /** The session's CSRF token. `undefined` while there is no `owner`. */
  csrf?: string;
  /** The listed boards, newest save first, or `null` before listing. */
  records: AccountBoardSummary[] | null;
  /** The saved board that "update" writes to, or `null` if there is none. */
  target: AccountBoardSummary | null;
  /** The account board loaded into the editor, or `null` if none was loaded. */
  editorRecord: AccountBoardSummary | null;
  /** The title to save the board under. */
  title: string;
  /** Sets {@link AccountBoardsState.title}. */
  setTitle: Dispatch<SetStateAction<string>>;
  /** Whether a request is in progress. Only one runs at a time. */
  pending: boolean;
  /**
   * The outcome of the last request: `listed`, `saved`, `loaded` or `deleted`
   * on success, an error code on failure, or an empty string.
   */
  message: AccountBoardMessage | '';
  /** Fetches the user's boards into {@link AccountBoardsState.records}. */
  list: () => Promise<void>;
  /**
   * Saves the board under the trimmed title, as a new board or, when `update`
   * is `true`, as a new revision of the target. Does nothing without a title.
   */
  save: (snapshot: Omit<AccountBoardSnapshot, 'title'>, update: boolean) => Promise<void>;
  /** Fetches a board and passes it to `apply`, then makes it the target. */
  load: (id: string, apply: (record: AccountBoardRecord) => void) => Promise<void>;
  /** Deletes a board from the account. */
  remove: (record: AccountBoardSummary) => Promise<void>;
}
/** Returns the summary fields of an account board record. */
function summarize({ id, title, revision, updatedAt }: AccountBoardRecord): AccountBoardSummary {
  return { id, title, revision, updatedAt };
}

/**
 * Returns state and actions for saving, listing, loading and deleting boards
 * in the signed-in user's hosted account.
 *
 * Requests go to the identity server, run one at a time and time out after
 * 10 seconds. A failure refreshes the identity. Changing account or session
 * cancels the running request and clears the list and target, but keeps the
 * title and loaded board.
 */
export function useAccountBoards(): AccountBoardsState {
  const identity = useIdentity();
  const owner =
    identity.status === 'authenticated' && !identity.pending ? identity.session?.userId : undefined;
  const csrf = owner ? identity.session?.csrf : undefined;
  const sessionScope = owner && csrf ? `${owner}:${csrf}` : undefined;
  const scope = useRef(sessionScope);
  scope.current = sessionScope;
  const request = useRef<AbortController | null>(null);
  const [records, setRecords] = useState<AccountBoardSummary[] | null>(null);
  const [target, setTarget] = useState<(AccountBoardSummary & { owner: string }) | null>(null);
  const [editorRecord, setEditorRecord] = useState<AccountBoardSummary | null>(null);
  const [title, setTitle] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<AccountBoardMessage | ''>('');
  useEffect(() => {
    request.current?.abort();
    request.current = null;
    setRecords(null);
    setTarget(null);
    setPending(false);
    setMessage((current) => (owner ? '' : current));
    // The edited snapshot and its title survive account changes and authority outages.
  }, [owner, sessionScope]);
  useEffect(() => () => request.current?.abort(), []);

  async function run<T>(
    work: (owner: string, signal: AbortSignal) => Promise<T>,
    apply: (result: T) => void,
    success: AccountBoardMessage,
  ): Promise<void> {
    if (!owner || !csrf || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setMessage('');
    try {
      const result = await work(
        owner,
        AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      );
      if (controller.signal.aborted || scope.current !== sessionScope) return;
      apply(result);
      setMessage(success);
    } catch (error) {
      if (controller.signal.aborted || scope.current !== sessionScope) return;
      console.warn('Account board operation failed.');
      const code = error instanceof AccountBoardError ? error.code : 'unavailable';
      if (code === 'unavailable' || code === 'session_ended' || code === 'session_changed') {
        setRecords(null);
        setTarget(null);
      }
      setMessage(
        success === 'deleted' && code === 'unavailable'
          ? 'delete_unconfirmed'
          : toAccountBoardMessage(code),
      );
      void identity.refresh();
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }
  async function list(): Promise<void> {
    await run((user, signal) => listAccountBoards(user, signal, csrf), setRecords, 'listed');
  }
  async function save(
    snapshot: Omit<AccountBoardSnapshot, 'title'>,
    update: boolean,
  ): Promise<void> {
    const selected = target?.owner === owner ? target : null;
    if (!title.trim() || (update && !selected)) return;
    // Capture at click time; later editor changes are not silently saved or reset.
    const captured = structuredClone({ ...snapshot, title: title.trim() });
    await run(
      (user, signal) =>
        saveAccountBoard(
          user,
          captured,
          signal,
          update ? (selected ?? undefined) : undefined,
          csrf,
        ),
      (result) => {
        const summary = summarize(result);
        setTarget({ ...summary, owner: owner! });
        if (editorRecord) setEditorRecord(summary);
        setRecords((previous) =>
          previous ? [summary, ...previous.filter((entry) => entry.id !== summary.id)] : previous,
        );
      },
      'saved',
    );
  }
  async function load(id: string, apply: (record: AccountBoardRecord) => void): Promise<void> {
    await run(
      (user, signal) => loadAccountBoard(user, id, signal, csrf),
      (result) => {
        apply(result);
        const summary = summarize(result);
        setEditorRecord(summary);
        setTarget({ ...summary, owner: owner! });
        setTitle(summary.title);
      },
      'loaded',
    );
  }
  async function remove(record: AccountBoardSummary): Promise<void> {
    if (!csrf) return;
    await run(
      (user, signal) => deleteAccountBoard(user, record, signal, csrf),
      () => {
        setRecords((previous) => previous?.filter((entry) => entry.id !== record.id) ?? null);
        setTarget((previous) => (previous?.id === record.id ? null : previous));
      },
      'deleted',
    );
  }
  return {
    identity,
    owner,
    csrf,
    records,
    target: target?.owner === owner ? target : null,
    editorRecord,
    title,
    setTitle,
    pending,
    message,
    list,
    save,
    load,
    remove,
  };
}
