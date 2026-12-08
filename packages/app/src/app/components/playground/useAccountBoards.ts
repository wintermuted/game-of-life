import { useEffect, useRef, useState } from 'react';
import {
  AccountBoardError,
  type AccountBoardRecord,
  type AccountBoardSnapshot,
  type AccountBoardSummary,
} from '@game-of-life/api';
import { useIdentity } from '../../identity/useIdentity';
import {
  deleteAccountBoard,
  listAccountBoards,
  loadAccountBoard,
  saveAccountBoard,
} from '../../identity/boards';
import type { Dispatch, SetStateAction } from 'react';

export interface AccountBoardsState {
  identity: ReturnType<typeof useIdentity>;
  owner?: string;
  csrf?: string;
  records: AccountBoardSummary[] | null;
  target: AccountBoardSummary | null;
  editorRecord: AccountBoardSummary | null;
  title: string;
  setTitle: Dispatch<SetStateAction<string>>;
  pending: boolean;
  message: string;
  list: () => Promise<void>;
  save: (snapshot: Omit<AccountBoardSnapshot, 'title'>, update: boolean) => Promise<void>;
  load: (id: string, apply: (record: AccountBoardRecord) => void) => Promise<void>;
  remove: (record: AccountBoardSummary) => Promise<void>;
}
function summarize({ id, title, revision, updatedAt }: AccountBoardRecord): AccountBoardSummary {
  return { id, title, revision, updatedAt };
}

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
  const [message, setMessage] = useState('');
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
    success: string,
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
      setMessage(success === 'deleted' && code === 'unavailable' ? 'delete_unconfirmed' : code);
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
