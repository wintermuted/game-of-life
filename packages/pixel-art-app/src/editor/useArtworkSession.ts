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

/** The saving, loading, draft, import and export state and actions of the open artwork. */
export interface ArtworkSession {
  /** The stored revision the open artwork is based on, or `null` if it is not in the store. */
  revision: string | null;
  /** The saved artwork in the store. */
  listing: LibraryListing;
  /** The recoverable drafts of unsaved edits in the store. */
  drafts: LibraryListing;
  /** The current storage or export error, or `null` if there is none. */
  error: string | null;
  /** Why unsaved edits could not be backed up as a draft, or `null` if the last backup worked. */
  draftError: string | null;
  /** Why the store is disconnected, or `null` while it is connected. */
  connectionError: string | null;
  /** Whether another canvas panel holds the writable lease for this artwork. */
  readOnly: boolean;
  /** A short confirmation to show the user, or `null` if there is none. */
  notice: string | null;
  /** Whether a save is in progress. */
  busy: boolean;
  /** Clears {@link ArtworkSession.error} and {@link ArtworkSession.conflict}. */
  dismissError: () => void;
  /** Shows an error message as {@link ArtworkSession.error}. */
  reportError: (message: string) => void;
  /** Clears {@link ArtworkSession.notice}. */
  dismissNotice: () => void;
  /** Reloads the saved artwork and draft listings from the store. */
  refresh: () => Promise<void>;
  /** Whether the stored artwork changed elsewhere, so saving would overwrite someone's edits. */
  conflict: boolean;
  /** Saves the open artwork over its revision; resolves to whether it was saved. */
  save: () => Promise<boolean>;
  /** Saves the open edits as a new artwork named "… (copy)"; resolves to whether it was saved. */
  saveAsCopy: () => Promise<boolean>;
  /** Opens a saved artwork by id, after confirming that unsaved changes may be discarded. */
  open: (id: string) => Promise<void>;
  /** Deletes a saved artwork by id from the store. */
  remove: (id: string) => Promise<void>;
  /** Opens the draft of an artwork by id as unsaved edits, confirming a switch first. */
  recoverDraft: (id: string) => Promise<void>;
  /** Deletes the draft of an artwork by id. */
  discardDraft: (id: string) => Promise<void>;
  /** Opens a new blank artwork of a size in pixels, after confirming discarding changes. */
  createNew: (name: string, width: number, height: number) => void;
  /** Opens a JSON artwork file's text as a new unsaved artwork, or reports why it is invalid. */
  importJson: (text: string) => void;
  /** Opens artwork as a new unsaved artwork; `false` if the user kept their changes. */
  importArtwork: (artwork: Omit<PixelDocument, 'id'>) => boolean;
  /** Opens a copy of an example as a new unsaved artwork, after confirming discarding changes. */
  openExample: (example: PixelDocument) => void;
  /** Downloads the open artwork as a JSON file. */
  exportJson: () => void;
  /** Downloads one frame (the first by default) as a PNG at a scale. */
  exportPng: (scale: PngScale, frameIndex?: number) => void;
  /** Downloads every frame, or a sheet animation (required for sheets), as a GIF at a scale. */
  exportGif: (scale: PngScale, animation?: SheetAnimation) => void;
}

/**
 * Returns the session that saves, loads, backs up and exports the editor's artwork through a
 * store, following changes the store reports from other panels and writers.
 *
 * @param store - Where artwork and drafts are kept. Unsaved edits are backed up to it as drafts.
 * @param editor - The editor whose document the session saves and replaces.
 * @param confirmDiscard - Asks whether unsaved changes may be discarded; returns whether they may.
 * @param initialRevision - The stored revision of the editor's first document. Defaults to `null`.
 */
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
