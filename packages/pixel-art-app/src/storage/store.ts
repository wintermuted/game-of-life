import { PixelDocument } from '../domain';
import { PixelArtError } from '../i18n/PixelArtError';
import {
  LibraryListing,
  LocalPixelLibrary,
  RevisionedDocument,
  StorageResult,
} from './localLibrary';

/**
 * A document plus an opaque optimistic-concurrency revision. For drafts the revision is the
 * saved revision the edits started from, so a stale draft can never overwrite newer work. A
 * `warning` says a save committed but its draft could not be removed; it stays a translatable
 * error, so the editor translates it when it shows it.
 */
export type StoredArtwork = RevisionedDocument & { warning?: PixelArtError };

/** Options for {@link ArtworkStore.save}. */
export interface SaveOptions {
  /** The revision the edits started from, or `null` if the artwork must not already exist. */
  expectedRevision: string | null;
}

/** A change pushed by shared stores (the canvas server) when another writer changes artwork. */
export type StoreEvent =
  | { type: 'asset-changed'; id: string; revision: string | null; origin: string }
  | { type: 'drafts-changed' }
  | {
      type: 'connection';
      connected: boolean;
      /** Why the store is disconnected, in English. */
      message?: string;
      /** The same reason as a translatable message, when there is one. */
      localized?: PixelArtError;
    }
  | { type: 'ownership'; writable: boolean }
  // Another writer is about to commit this artwork: stop edits and acknowledge.
  | { type: 'pause'; requestId: string; id: string }
  | { type: 'resume'; requestId: string };

/** A place artwork and drafts are kept: this browser or the shared canvas server. */
export interface ArtworkStore {
  /** Which kind of store this is. */
  kind: 'browser' | 'canvas';
  /**
   * Starts sending changes from other writers to a listener. Only shared stores have this.
   *
   * @returns A function that stops sending changes.
   */
  subscribe?(listener: (event: StoreEvent) => void): () => void;
  /** Tells a shared store which artwork this editor shows and whether it has unsaved edits. */
  reportState?(state: { documentId: string; dirty: boolean; revision: string | null }): void;
  /** Tells a shared store that this editor has paused for a `pause` event. */
  acknowledgePause?(
    requestId: string,
    state: { documentId: string; dirty: boolean },
  ): Promise<void>;
  /** Lists saved artwork. */
  list(): Promise<StorageResult<LibraryListing>>;
  /** Loads saved artwork with its revision. */
  load(id: string): Promise<StorageResult<StoredArtwork>>;
  /** Saves artwork, failing with code `'conflict'` if the stored revision has changed. */
  save(document: PixelDocument, options: SaveOptions): Promise<StorageResult<StoredArtwork>>;
  /** Deletes saved artwork, failing with code `'conflict'` if it is not at `revision`. */
  remove(id: string, revision: string | null): Promise<StorageResult<void>>;
  /** Lists drafts. */
  listDrafts(): Promise<StorageResult<LibraryListing>>;
  /** Loads a draft with the revision its edits started from. */
  loadDraft(id: string): Promise<StorageResult<StoredArtwork>>;
  /** Saves unsaved edits as the artwork's draft, based on `baseRevision` (`null` if new). */
  saveDraft(document: PixelDocument, baseRevision: string | null): Promise<StorageResult<void>>;
  /** Deletes an artwork's draft, if any. */
  clearDraft(id: string): Promise<StorageResult<void>>;
}

/** An {@link ArtworkStore} kept in this browser's `localStorage`. */
export class BrowserArtworkStore implements ArtworkStore {
  /** Always `'browser'`. */
  readonly kind = 'browser' as const;
  private readonly library: LocalPixelLibrary;

  /** Creates a store over a browser library. */
  constructor(library: LocalPixelLibrary) {
    this.library = library;
  }

  /** Lists saved artwork. */
  async list(): Promise<StorageResult<LibraryListing>> {
    return this.library.list();
  }

  /** Loads saved artwork with its revision. */
  async load(id: string): Promise<StorageResult<StoredArtwork>> {
    return this.library.load(id);
  }

  /** Saves artwork and, on success, deletes its draft. */
  async save(
    document: PixelDocument,
    { expectedRevision }: SaveOptions,
  ): Promise<StorageResult<StoredArtwork>> {
    const result = this.library.save(document, expectedRevision);
    if (result.ok) this.library.clearDraft(document.id);
    return result;
  }

  /** Deletes saved artwork if it is still at `revision`. */
  async remove(id: string, revision: string | null): Promise<StorageResult<void>> {
    return this.library.remove(id, revision);
  }

  /** Lists drafts. */
  async listDrafts(): Promise<StorageResult<LibraryListing>> {
    return this.library.listDrafts();
  }

  /** Loads a draft with the revision its edits started from. */
  async loadDraft(id: string): Promise<StorageResult<StoredArtwork>> {
    return this.library.loadDraft(id);
  }

  /** Saves unsaved edits as the artwork's draft. */
  async saveDraft(
    document: PixelDocument,
    baseRevision: string | null,
  ): Promise<StorageResult<void>> {
    return this.library.saveDraft(document, baseRevision);
  }

  /** Deletes an artwork's draft, if any. */
  async clearDraft(id: string): Promise<StorageResult<void>> {
    return this.library.clearDraft(id);
  }
}

/** Creates a store in this browser's `localStorage`, or returns why storage is unavailable. */
export function createBrowserStore(): ArtworkStore | PixelArtError {
  const library = LocalPixelLibrary.fromWindow();
  return library instanceof LocalPixelLibrary ? new BrowserArtworkStore(library) : library;
}
