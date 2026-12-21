import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { PixelArtError } from '../i18n/PixelArtError';
import { errorText, failureText } from '../i18n/errorText';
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
  /**
   * A short confirmation to show the user, or `null` if there is none. It stays in the language
   * it was written in if the user switches language while it is showing.
   */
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
  const { t } = useTranslation();
  // Effects that must not restart when the language changes read the latest `t` from here.
  const tRef = useRef(t);
  tRef.current = t;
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
    const text = tRef.current;
    if (nextListing.ok) setListing(nextListing.value);
    else setError(text('messages.listFailed', { detail: failureText(text, nextListing) }));
    if (nextDrafts.ok) setDrafts(nextDrafts.value);
    else setError(text('messages.listDraftsFailed', { detail: failureText(text, nextDrafts) }));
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
        setConnectionError(
          event.connected
            ? null
            : event.localized
              ? errorText(tRef.current, event.localized)
              : (event.message ?? tRef.current('errors.disconnected')),
        );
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
        setError(tRef.current('messages.changedWhileDirty'));
        return;
      }
      if (event.revision === null) {
        setRevision(null);
        setNotice(tRef.current('messages.deletedElsewhere'));
        return;
      }
      reloading = store.load(event.id).then((result) => {
        if (!result.ok || documentRef.current.id !== event.id) return;
        if (dirtyRef.current) {
          setConflict(true);
          setError(tRef.current('messages.changedElsewhere'));
          return;
        }
        load(result.value.document, { saved: true });
        setRevision(result.value.revision);
        setNotice(tRef.current('messages.reloaded', { name: result.value.document.name }));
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
          result.ok
            ? null
            : tRef.current('messages.draftFailed', {
                detail: failureText(tRef.current, result),
              }),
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
        const detail = failureText(t, result);
        setError(
          result.code === 'conflict'
            ? t('messages.notSaved', { detail })
            : t('messages.saveFailed', { detail }),
        );
        return false;
      }
      setConflict(false);
      setRevision(result.value.revision);
      // Only mark clean if nothing changed while the save was in flight.
      if (documentRef.current === target) markSaved(target);
      setError(null);
      setNotice(
        result.value.warning ??
          t('messages.saved', { name: target.name, place: t(`store.${store.kind}`) }),
      );
      await refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }, [t, store, revision, markSaved, refresh]);

  const saveAsCopy = useCallback(async (): Promise<boolean> => {
    const source = documentRef.current;
    const overhead = t('messages.copyName', { name: '' }).length;
    const copy = withIdentity(
      source,
      newDocumentId(),
      t('messages.copyName', { name: source.name.slice(0, MAX_NAME_LENGTH - overhead) }),
    );
    const result = await store.save(copy, { expectedRevision: null });
    if (!result.ok) {
      setError(t('messages.copyFailed', { detail: failureText(t, result) }));
      return false;
    }
    await store.clearDraft(source.id);
    load(result.value.document, { saved: true });
    setRevision(result.value.revision);
    setConflict(false);
    setError(null);
    setNotice(t('messages.savedAsCopy', { name: copy.name }));
    await refresh();
    return true;
  }, [t, store, load, refresh]);

  const open = useCallback(
    async (id: string) => {
      if (!guard()) return;
      const result = await store.load(id);
      if (!result.ok) {
        setError(t('messages.openFailed', { detail: failureText(t, result) }));
        return;
      }
      load(result.value.document, { saved: true });
      setRevision(result.value.revision);
      setError(null);
    },
    [t, store, guard, load],
  );

  const remove = useCallback(
    async (id: string) => {
      const target = await store.load(id);
      const result = await store.remove(id, target.ok ? target.value.revision : null);
      if (!result.ok) setError(t('messages.deleteFailed', { detail: failureText(t, result) }));
      if (result.ok && id === documentRef.current.id) setRevision(null);
      await refresh();
    },
    [t, store, refresh],
  );

  const recoverDraft = useCallback(
    async (id: string) => {
      if (id !== documentRef.current.id && !guard()) return;
      const draft = await store.loadDraft(id);
      if (!draft.ok) {
        setError(t('messages.recoverFailed', { detail: failureText(t, draft) }));
        return;
      }
      // Keep the draft's base revision so saving cannot clobber artwork saved after it.
      load(draft.value.document, { saved: false });
      setRevision(draft.value.revision);
      setConflict(false);
      setNotice(t('messages.recovered', { name: draft.value.document.name }));
    },
    [t, store, guard, load],
  );

  const discardDraft = useCallback(
    async (id: string) => {
      const result = await store.clearDraft(id);
      if (!result.ok) setError(t('messages.discardFailed', { detail: failureText(t, result) }));
      await refresh();
    },
    [t, store, refresh],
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
      setNotice(t('messages.imported', { name: imported.name }));
      return true;
    },
    [t, guard, load],
  );

  const importJson = useCallback(
    (text: string): void => {
      try {
        importArtwork(parsePixelDocument(text));
      } catch (cause) {
        setError(t('messages.importFailed', { detail: errorText(t, cause) }));
      }
    },
    [t, importArtwork],
  );

  const openExample = useCallback(
    (example: PixelDocument) => {
      if (!guard()) return;
      // Examples are read-only templates; each open is an independent new artwork.
      load(withIdentity(example, newDocumentId()), { saved: false });
      setRevision(null);
      setConflict(false);
      setError(null);
      setNotice(t('messages.openedExample', { name: example.name }));
    },
    [t, guard, load],
  );

  const exportJson = useCallback(() => {
    const target = documentRef.current;
    try {
      downloadBlob(
        new Blob([serializePixelDocument(target)], { type: 'application/json' }),
        jsonFileName(target.name),
      );
    } catch (cause) {
      setError(t('messages.exportJsonFailed', { detail: errorText(t, cause) }));
    }
  }, [t]);

  const exportPng = useCallback(
    (scale: PngScale, frameIndex = 0) => {
      const target: PixelDocument = documentRef.current;
      try {
        const bytes = encodePng(target, scale, frameIndex);
        downloadBlob(
          new Blob([bytes.buffer as ArrayBuffer], { type: 'image/png' }),
          pngFileName(target, scale),
        );
      } catch (cause) {
        setError(t('messages.exportPngFailed', { detail: errorText(t, cause) }));
      }
    },
    [t],
  );

  const exportGif = useCallback(
    (scale: PngScale, animation?: SheetAnimation) => {
      const target = documentRef.current;
      try {
        if (target.sheet && !animation) throw new PixelArtError('chooseSheetAnimation');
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
        setError(t('messages.exportGifFailed', { detail: errorText(t, cause) }));
      }
    },
    [t],
  );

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
