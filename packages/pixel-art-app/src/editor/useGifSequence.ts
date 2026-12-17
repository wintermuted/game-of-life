import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_GIF_DELAY_MS,
  MAX_GIF_FRAMES,
  PixelDocument,
  PngScale,
  encodeGif,
  gifFileName,
} from '../domain';
import { downloadBlob } from '../storage/files';
import { LibraryEntry } from '../storage/localLibrary';
import { ArtworkStore } from '../storage/store';

export interface GifSettings {
  name: string;
  delayMs: number;
  scale: PngScale;
  // 0 loops forever.
  plays: number;
}

export interface GifSequence {
  frames: LibraryEntry[];
  settings: GifSettings;
  setSettings: (next: GifSettings) => void;
  canAdd: (entry: LibraryEntry) => boolean;
  add: (entry: LibraryEntry) => void;
  remove: (index: number) => void;
  move: (index: number, offset: number) => void;
  clear: () => void;
  previewUrl: string | null;
  error: string | null;
  busy: boolean;
  exportGif: () => Promise<void>;
}

export const DEFAULT_GIF_SETTINGS: GifSettings = {
  name: 'Animation',
  delayMs: DEFAULT_GIF_DELAY_MS,
  scale: 4,
  plays: 0,
};

function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

async function loadFrames(store: ArtworkStore, frames: LibraryEntry[]): Promise<PixelDocument[]> {
  const cache = new Map<string, PixelDocument>();
  const documents: PixelDocument[] = [];
  for (const frame of frames) {
    let document = cache.get(frame.id);
    if (!document) {
      const result = await store.load(frame.id);
      if (!result.ok) throw new Error(`Could not load "${frame.name}": ${result.error}`);
      document = result.value.document;
      cache.set(frame.id, document);
    }
    documents.push(document);
  }
  return documents;
}

export async function buildGif(
  store: ArtworkStore,
  frames: LibraryEntry[],
  settings: GifSettings,
): Promise<Uint8Array> {
  const documents = await loadFrames(store, frames);
  return encodeGif(
    documents.map((document) => ({ document, delayMs: settings.delayMs })),
    { scale: settings.scale, plays: settings.plays },
  );
}

function gifBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
}

export default function useGifSequence(store: ArtworkStore, entries: LibraryEntry[]): GifSequence {
  const [frameIds, setFrameIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<GifSettings>(DEFAULT_GIF_SETTINGS);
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
    buildGif(store, frames, settings).then(
      (bytes) => {
        if (cancelled) return;
        url = URL.createObjectURL(gifBlob(bytes));
        setPreviewUrl(url);
        setError(null);
      },
      (cause: unknown) => {
        if (cancelled) return;
        setPreviewUrl(null);
        setError(errorText(cause));
      },
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [store, frames, settings]);

  const exportGif = useCallback(async () => {
    setBusy(true);
    try {
      const bytes = await buildGif(store, frames, settings);
      downloadBlob(gifBlob(bytes), gifFileName(settings.name, settings.scale));
      setError(null);
    } catch (cause) {
      setError(`GIF export failed: ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }, [store, frames, settings]);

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
