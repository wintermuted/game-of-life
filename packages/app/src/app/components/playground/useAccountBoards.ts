import { useEffect, useRef, useState } from 'react';
import {
  AccountBoardError,
  type AccountBoardRecord,
  type AccountBoardSnapshot,
  type AccountBoardSummary,
} from '@game-of-life/api';
import { useIdentity } from '../../identity/useIdentity';
import { listAccountBoards, loadAccountBoard, saveAccountBoard } from '../../identity/boards';
import type { Dispatch, SetStateAction } from 'react';

export interface AccountBoardsState {
  identity: ReturnType<typeof useIdentity>;
  owner?: string;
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
}
function summarize({ id, title, revision, updatedAt }: AccountBoardRecord): AccountBoardSummary {
  return { id, title, revision, updatedAt };
}

export function useAccountBoards(): AccountBoardsState {
  const identity = useIdentity();
  const owner =
    identity.status === 'authenticated' && !identity.pending ? identity.session?.userId : undefined;
  const scope = useRef(owner);
  scope.current = owner;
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
  }, [owner]);
  useEffect(() => () => request.current?.abort(), []);

  async function run<T>(
    work: (owner: string, signal: AbortSignal) => Promise<T>,
    apply: (result: T) => void,
    success: string,
  ): Promise<void> {
    if (!owner || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setMessage('');
    try {
      const result = await work(
        owner,
        AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      );
      if (controller.signal.aborted || scope.current !== owner) return;
      apply(result);
      setMessage(success);
    } catch (error) {
      if (controller.signal.aborted || scope.current !== owner) return;
      console.warn('Account board operation failed.');
      const code = error instanceof AccountBoardError ? error.code : 'unavailable';
      if (code === 'unavailable' || code === 'session_ended' || code === 'session_changed') {
        setRecords(null);
        setTarget(null);
      }
      setMessage(code);
      void identity.refresh();
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }
  async function list(): Promise<void> {
    await run(listAccountBoards, setRecords, 'listed');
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
        saveAccountBoard(user, captured, signal, update ? (selected ?? undefined) : undefined),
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
      (user, signal) => loadAccountBoard(user, id, signal),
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
  return {
    identity,
    owner,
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
  };
}
