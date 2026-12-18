import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_NAME_LENGTH,
  PixelDocument,
  PngScale,
  assertPixelDocument,
  createPixelDocument,
  documentGifFrames,
  encodeGif,
  encodePng,
  frameImage,
  gifFileName,
  parsePixelDocument,
  pngFileName,
  serializePixelDocument,
  withIdentity,
} from '../domain';
import { SheetAnimation, makeSheetGrid, sheetAnimationFrames } from '../domain/spritesheet';
import { downloadBlob, jsonFileName, newDocumentId } from '../storage/files';
import { LibraryListing } from '../storage/localLibrary';
import { ArtworkStore } from '../storage/store';
import { PixelEditor } from './usePixelEditor';

const DRAFT_DELAY_MS = 400;
const PAUSE_LIMIT_MS = 10_000;
const EMPTY: LibraryListing = { entries: [], invalidKeys: [] };

export interface ArtworkSession {
  revision: string | null;
  listing: LibraryListing;
  drafts: LibraryListing;
  error: string | null;
  draftError: string | null;
  connectionError: string | null;
  // Another canvas panel holds the writable lease for this artwork.
  readOnly: boolean;
  notice: string | null;
  busy: boolean;
  dismissError: () => void;
  reportError: (message: string) => void;
  dismissNotice: () => void;
  refresh: () => Promise<void>;
  conflict: boolean;
  save: () => Promise<boolean>;
  saveAsCopy: () => Promise<boolean>;
  open: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  recoverDraft: (id: string) => Promise<void>;
  discardDraft: (id: string) => Promise<void>;
  createNew: (name: string, width: number, height: number) => void;
  importJson: (text: string) => void;
  importArtwork: (artwork: Omit<PixelDocument, 'id'>) => boolean;
  openExample: (example: PixelDocument) => void;
  exportJson: () => void;
  // Exports one frame (the first by default).
  exportPng: (scale: PngScale, frameIndex?: number) => void;
  // Exports every frame with its own delay and the artwork's play count.
  exportGif: (scale: PngScale, animation?: SheetAnimation) => void;
}

export default function useArtworkSession(
  store: ArtworkStore,
  editor: PixelEditor,
  confirmDiscard: () => boolean,
  initialRevision: string | null = null,
): ArtworkSession {
  const [revision, setRevision] = useState<string | null>(initialRevision);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [listing, setListing] = useState<LibraryListing>(EMPTY);
  const [drafts, setDrafts] = useState<LibraryListing>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { document, dirty, load, markSaved, pause, resume: resumeEditing } = editor;
  const documentRef = useRef(document);
  documentRef.current = document;
  const revisionRef = useRef(revision);
  revisionRef.current = revision;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const [conflict, setConflict] = useState(false);

  const refresh = useCallback(async () => {
    const [nextListing, nextDrafts] = await Promise.all([store.list(), store.listDrafts()]);
    if (nextListing.ok) setListing(nextListing.value);
    else setError(`Could not list saved artwork: ${nextListing.error}`);
    if (nextDrafts.ok) setDrafts(nextDrafts.value);
    else setError(`Could not list recoverable drafts: ${nextDrafts.error}`);
  }, [store]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    store.reportState?.({ documentId: document.id, dirty, revision });
  }, [store, document.id, dirty, revision]);

  useEffect(() => {
    if (!store.subscribe) return;
    let reloading: Promise<void> = Promise.resolve();
    let resumeTimer: ReturnType<typeof setTimeout> | undefined;
    const resume = () => {
      clearTimeout(resumeTimer);
      void reloading.then(() => resumeEditing());
    };
    const unsubscribe = store.subscribe((event) => {
      if (event.type === 'connection') {
        setConnectionError(event.connected ? null : (event.message ?? 'Disconnected.'));
        return;
      }
      if (event.type === 'ownership') {
        setReadOnly(!event.writable);
        return;
      }
      if (event.type === 'pause') {
        const { dirty: busy } = pause();
        // Never stay locked if the resume event is lost.
        resumeTimer = setTimeout(() => resumeEditing(), PAUSE_LIMIT_MS);
        void store.acknowledgePause?.(event.requestId, {
          documentId: documentRef.current.id,
          dirty: busy,
        });
        return;
      }
      if (event.type === 'resume') {
        resume();
        return;
      }
      void refresh();
      if (event.type !== 'asset-changed' || event.id !== documentRef.current.id) return;
      if (event.revision === revisionRef.current) return;
      if (dirtyRef.current) {
        // Never replace unsaved edits; the next save will be rejected as a conflict anyway.
        setConflict(true);
        setError(
          'This artwork was changed elsewhere while you have unsaved edits. Save as a copy to keep both.',
        );
        return;
      }
      if (event.revision === null) {
        setRevision(null);
        setNotice('This artwork was deleted elsewhere; saving will create it again.');
        return;
      }
      reloading = store.load(event.id).then((result) => {
        if (!result.ok || documentRef.current.id !== event.id) return;
        if (dirtyRef.current) {
          setConflict(true);
          setError('This artwork was changed elsewhere. Save as a copy to keep your edits.');
          return;
        }
        load(result.value.document, { saved: true });
        setRevision(result.value.revision);
        setNotice(`Reloaded "${result.value.document.name}" after it was changed elsewhere.`);
      });
    });
    return () => {
      clearTimeout(resumeTimer);
      unsubscribe();
    };
  }, [store, refresh, load, pause, resumeEditing]);

  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => {
      void store.saveDraft(document, revisionRef.current).then((result) => {
        setDraftError(
          result.ok ? null : `Unsaved edits could not be backed up as a draft: ${result.error}`,
        );
        if (result.ok) void store.listDrafts().then((next) => next.ok && setDrafts(next.value));
      });
    }, DRAFT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [store, document, dirty]);

  const guard = useCallback((): boolean => !dirty || confirmDiscard(), [dirty, confirmDiscard]);

  const save = useCallback(async (): Promise<boolean> => {
    const target = documentRef.current;
    setBusy(true);
    try {
      const result = await store.save(target, { expectedRevision: revision });
      if (!result.ok) {
        setConflict(result.code === 'conflict');
        setError(
          result.code === 'conflict'
            ? `Not saved: ${result.error} Your edits are still open; save them as a copy to keep both.`
            : `Save failed; your edits are still open. ${result.error}`,
        );
        return false;
      }
      setConflict(false);
      setRevision(result.value.revision);
      // Only mark clean if nothing changed while the save was in flight.
      if (documentRef.current === target) markSaved(target);
      setError(null);
      setNotice(result.value.warning ?? `Saved "${target.name}" to ${store.label.toLowerCase()}.`);
      await refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }, [store, revision, markSaved, refresh]);

  const saveAsCopy = useCallback(async (): Promise<boolean> => {
    const source = documentRef.current;
    const suffix = ' (copy)';
    const copy = withIdentity(
      source,
      newDocumentId(),
      `${source.name.slice(0, MAX_NAME_LENGTH - suffix.length)}${suffix}`,
    );
    const result = await store.save(copy, { expectedRevision: null });
    if (!result.ok) {
      setError(`Copy not saved; your edits are still open. ${result.error}`);
      return false;
    }
    await store.clearDraft(source.id);
    load(result.value.document, { saved: true });
    setRevision(result.value.revision);
    setConflict(false);
    setError(null);
    setNotice(`Saved your edits as "${copy.name}"; the newer saved artwork was left intact.`);
    await refresh();
    return true;
  }, [store, load, refresh]);

  const open = useCallback(
    async (id: string) => {
      if (!guard()) return;
      const result = await store.load(id);
      if (!result.ok) {
        setError(`Could not open artwork: ${result.error}`);
        return;
      }
      load(result.value.document, { saved: true });
      setRevision(result.value.revision);
      setError(null);
    },
    [store, guard, load],
  );

  const remove = useCallback(
    async (id: string) => {
      const target = await store.load(id);
      const result = await store.remove(id, target.ok ? target.value.revision : null);
      if (!result.ok) setError(`Could not delete artwork: ${result.error}`);
      if (result.ok && id === documentRef.current.id) setRevision(null);
      await refresh();
    },
    [store, refresh],
  );

  const recoverDraft = useCallback(
    async (id: string) => {
      if (id !== documentRef.current.id && !guard()) return;
      const draft = await store.loadDraft(id);
      if (!draft.ok) {
        setError(`Could not recover draft: ${draft.error}`);
        return;
      }
      // Keep the draft's base revision so saving cannot clobber artwork saved after it.
      load(draft.value.document, { saved: false });
      setRevision(draft.value.revision);
      setConflict(false);
      setNotice(`Recovered unsaved draft of "${draft.value.document.name}". Save to keep it.`);
    },
    [store, guard, load],
  );

  const discardDraft = useCallback(
    async (id: string) => {
      const result = await store.clearDraft(id);
      if (!result.ok) setError(`Could not discard draft: ${result.error}`);
      await refresh();
    },
    [store, refresh],
  );

  const createNew = useCallback(
    (name: string, width: number, height: number) => {
      if (!guard()) return;
      load(createPixelDocument({ id: newDocumentId(), name, width, height }), { saved: false });
      setRevision(null);
    },
    [guard, load],
  );

  const importArtwork = useCallback(
    (artwork: Omit<PixelDocument, 'id'>): boolean => {
      if (!guard()) return false;
      const imported = assertPixelDocument({ ...artwork, id: newDocumentId() });
      load(imported, { saved: false });
      setRevision(null);
      setConflict(false);
      setError(null);
      setNotice(`Imported "${imported.name}" as a new artwork. Save to keep it.`);
      return true;
    },
    [guard, load],
  );

  const importJson = useCallback(
    (text: string): void => {
      try {
        importArtwork(parsePixelDocument(text));
      } catch (cause) {
        setError(`Import failed: ${cause instanceof Error ? cause.message : String(cause)}`);
      }
    },
    [importArtwork],
  );

  const openExample = useCallback(
    (example: PixelDocument) => {
      if (!guard()) return;
      // Examples are read-only templates; each open is an independent new artwork.
      load(withIdentity(example, newDocumentId()), { saved: false });
      setRevision(null);
      setConflict(false);
      setError(null);
      setNotice(`Opened the "${example.name}" example as a new artwork. Save to keep your copy.`);
    },
    [guard, load],
  );

  const exportJson = useCallback(() => {
    const target = documentRef.current;
    try {
      downloadBlob(
        new Blob([serializePixelDocument(target)], { type: 'application/json' }),
        jsonFileName(target.name),
      );
    } catch (cause) {
      setError(`JSON export failed: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }, []);

  const exportPng = useCallback((scale: PngScale, frameIndex = 0) => {
    const target: PixelDocument = documentRef.current;
    try {
      const bytes = encodePng(target, scale, frameIndex);
      downloadBlob(
        new Blob([bytes.buffer as ArrayBuffer], { type: 'image/png' }),
        pngFileName(target, scale),
      );
    } catch (cause) {
      setError(`PNG export failed: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }, []);

  const exportGif = useCallback((scale: PngScale, animation?: SheetAnimation) => {
    const target = documentRef.current;
    try {
      if (target.sheet && !animation) throw new Error('Choose a sheet animation to export.');
      const grid = target.sheet && makeSheetGrid(target.width, target.height, target.sheet.grid);
      const frames =
        grid && animation
          ? sheetAnimationFrames(frameImage(target), grid, animation).map(
              ({ pixels, delayMs }) => ({
                image: { width: grid.width, height: grid.height, pixels },
                delayMs,
              }),
            )
          : documentGifFrames(target);
      const bytes = encodeGif(frames, { scale, plays: animation?.plays ?? target.plays });
      downloadBlob(
        new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' }),
        gifFileName(animation ? `${target.name} ${animation.name}` : target.name, scale),
      );
    } catch (cause) {
      setError(`GIF export failed: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);

  return {
    revision,
    conflict,
    listing,
    drafts,
    error,
    draftError,
    connectionError,
    readOnly,
    notice,
    busy,
    dismissError: () => {
      setError(null);
      setConflict(false);
    },
    reportError: setError,
    dismissNotice,
    refresh,
    save,
    saveAsCopy,
    open,
    remove,
    recoverDraft,
    discardDraft,
    createNew,
    importJson,
    importArtwork,
    openExample,
    exportJson,
    exportPng,
    exportGif,
  };
}
