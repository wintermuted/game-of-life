import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  DEFAULT_GIF_DELAY_MS,
  MAX_GIF_FRAMES,
  PixelDocument,
  PngScale,
  encodeGif,
  gifFileName,
  sequenceGifFrames,
} from '../domain';
import { errorText, failureText } from '../i18n/errorText';
import { downloadBlob } from '../storage/files';
import { LibraryEntry } from '../storage/localLibrary';
import { ArtworkStore } from '../storage/store';

/** Settings for a GIF made from a sequence of saved artwork. */
export interface GifSettings {
  /** The name the downloaded file is based on. */
  name: string;
  /** How long each frame shows, in milliseconds. */
  delayMs: number;
  /** How many screen pixels each artwork pixel becomes, on each side. */
  scale: PngScale;
  /** How many times the GIF plays; `0` loops forever. */
  plays: number;
}

/** The frames, settings, preview and actions of a GIF built from saved artwork. */
export interface GifSequence {
  /** The saved artwork used as frames, in order. The same artwork may appear more than once. */
  frames: LibraryEntry[];
  /** The current GIF settings. */
  settings: GifSettings;
  /** Replaces the GIF settings. */
  setSettings: (next: GifSettings) => void;
  /** Returns whether an artwork can be added: there is room and it matches the frames' size. */
  canAdd: (entry: LibraryEntry) => boolean;
  /** Adds an artwork as the last frame, if {@link GifSequence.canAdd} allows it. */
  add: (entry: LibraryEntry) => void;
  /** Removes the frame at an index, 0-based. */
  remove: (index: number) => void;
  /** Swaps the frame at an index with the one `offset` places away; ignored past either end. */
  move: (index: number, offset: number) => void;
  /** Removes every frame. */
  clear: () => void;
  /** An object URL of the GIF preview, or `null` when there are no frames or it failed. */
  previewUrl: string | null;
  /** Why the preview or export failed, or `null` if it worked. */
  error: string | null;
  /** Whether an export is in progress. */
  busy: boolean;
  /** Builds the GIF and downloads it; failures are reported in {@link GifSequence.error}. */
  exportGif: () => Promise<void>;
}

/** The settings a new GIF sequence starts with, apart from its name, which is in the user's language. */
export const DEFAULT_GIF_SETTINGS: Omit<GifSettings, 'name'> = {
  delayMs: DEFAULT_GIF_DELAY_MS,
  scale: 4,
  plays: 0,
};

/**
 * Loads the documents for a sequence of saved artwork, loading each artwork once.
 *
 * @param t - The translate function for the active language.
 * @throws `Error` if an artwork can't be loaded; its message is in the user's language.
 */
async function loadFrames(
  t: TFunction,
  store: ArtworkStore,
  frames: LibraryEntry[],
): Promise<PixelDocument[]> {
  const cache = new Map<string, PixelDocument>();
  const documents: PixelDocument[] = [];
  for (const frame of frames) {
    let document = cache.get(frame.id);
    if (!document) {
      const result = await store.load(frame.id);
      if (!result.ok) {
        throw new Error(
          t('messages.loadFrameFailed', { name: frame.name, detail: failureText(t, result) }),
        );
      }
      document = result.value.document;
      cache.set(frame.id, document);
    }
    documents.push(document);
  }
  return documents;
}

/**
 * Loads saved artwork from a store and encodes it as a GIF, one artwork per frame.
 *
 * @param t - The translate function for the active language.
 * @returns The GIF file's bytes.
 * @throws `Error` if an artwork can't be loaded.
 */
export async function buildGif(
  t: TFunction,
  store: ArtworkStore,
  frames: LibraryEntry[],
  settings: GifSettings,
): Promise<Uint8Array> {
  const documents = await loadFrames(t, store, frames);
  return encodeGif(sequenceGifFrames(documents, settings.delayMs), {
    scale: settings.scale,
    plays: settings.plays,
  });
}

/** Wraps GIF bytes in a `Blob` with the `image/gif` type. */
function gifBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
}

/**
 * Returns a GIF sequence built from saved artwork, with a preview that rebuilds whenever the
 * frames or settings change. Frames whose artwork leaves `entries` drop out.
 *
 * @param store - The store the frames' artwork is loaded from.
 * @param entries - The saved artwork currently in the store.
 */
export default function useGifSequence(store: ArtworkStore, entries: LibraryEntry[]): GifSequence {
  const { t } = useTranslation();
  const [frameIds, setFrameIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<GifSettings>(() => ({
    name: t('gif.defaultName'),
    ...DEFAULT_GIF_SETTINGS,
  }));
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Frames whose artwork was deleted drop out; renamed or resized artwork refreshes.
  const frames = useMemo(() => {
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    return frameIds.flatMap((id) => {
      const entry = byId.get(id);
      return entry ? [entry] : [];
    });
  }, [entries, frameIds]);

  const canAdd = useCallback(
    (entry: LibraryEntry) =>
      frames.length < MAX_GIF_FRAMES &&
      (frames.length === 0 ||
        (entry.width === frames[0].width && entry.height === frames[0].height)),
    [frames],
  );

  useEffect(() => {
    if (frames.length === 0) {
      setPreviewUrl(null);
      setError(null);
      return;
    }
    let cancelled = false;
    let url: string | null = null;
    buildGif(t, store, frames, settings).then(
      (bytes) => {
        if (cancelled) return;
        url = URL.createObjectURL(gifBlob(bytes));
        setPreviewUrl(url);
        setError(null);
      },
      (cause: unknown) => {
        if (cancelled) return;
        setPreviewUrl(null);
        setError(errorText(t, cause));
      },
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [t, store, frames, settings]);

  const exportGif = useCallback(async () => {
    setBusy(true);
    try {
      const bytes = await buildGif(t, store, frames, settings);
      downloadBlob(gifBlob(bytes), gifFileName(settings.name, settings.scale));
      setError(null);
    } catch (cause) {
      setError(t('messages.exportGifFailed', { detail: errorText(t, cause) }));
    } finally {
      setBusy(false);
    }
  }, [t, store, frames, settings]);

  const add = useCallback(
    (entry: LibraryEntry) => {
      if (canAdd(entry)) setFrameIds(frames.map((frame) => frame.id).concat(entry.id));
    },
    [canAdd, frames],
  );

  const remove = useCallback(
    (index: number) => setFrameIds(frames.filter((_, at) => at !== index).map((frame) => frame.id)),
    [frames],
  );

  const move = useCallback(
    (index: number, offset: number) => {
      const target = index + offset;
      if (target < 0 || target >= frames.length) return;
      const ids = frames.map((frame) => frame.id);
      [ids[index], ids[target]] = [ids[target], ids[index]];
      setFrameIds(ids);
    },
    [frames],
  );

  return {
    frames,
    settings,
    setSettings,
    canAdd,
    add,
    remove,
    move,
    clear: () => setFrameIds([]),
    previewUrl,
    error,
    busy,
    exportGif,
  };
}
