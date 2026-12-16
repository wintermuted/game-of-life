import { PixelDocument } from '../domain';
import {
  LibraryListing,
  LocalPixelLibrary,
  RevisionedDocument,
  StorageResult,
} from './localLibrary';

// document plus an opaque optimistic-concurrency revision. For drafts the revision is the
// saved revision the edits started from, so a stale draft can never overwrite newer work.
export type StoredArtwork = RevisionedDocument;

export interface SaveOptions {
  // null means the artwork must not already exist (create-only).
  expectedRevision: string | null;
}

export interface ArtworkStore {
  kind: 'browser' | 'canvas';
  label: string;
  list(): Promise<StorageResult<LibraryListing>>;
  load(id: string): Promise<StorageResult<StoredArtwork>>;
  save(document: PixelDocument, options: SaveOptions): Promise<StorageResult<StoredArtwork>>;
  remove(id: string, revision: string | null): Promise<StorageResult<void>>;
  listDrafts(): Promise<StorageResult<LibraryListing>>;
  loadDraft(id: string): Promise<StorageResult<StoredArtwork>>;
  saveDraft(document: PixelDocument, baseRevision: string | null): Promise<StorageResult<void>>;
  clearDraft(id: string): Promise<StorageResult<void>>;
}

export class BrowserArtworkStore implements ArtworkStore {
  readonly kind = 'browser' as const;
  readonly label = 'This browser';
  private readonly library: LocalPixelLibrary;

  constructor(library: LocalPixelLibrary) {
    this.library = library;
  }

  async list(): Promise<StorageResult<LibraryListing>> {
    return this.library.list();
  }

  async load(id: string): Promise<StorageResult<StoredArtwork>> {
    return this.library.load(id);
  }

  async save(
    document: PixelDocument,
    { expectedRevision }: SaveOptions,
  ): Promise<StorageResult<StoredArtwork>> {
    const result = this.library.save(document, expectedRevision);
    if (result.ok) this.library.clearDraft(document.id);
    return result;
  }

  async remove(id: string, revision: string | null): Promise<StorageResult<void>> {
    return this.library.remove(id, revision);
  }

  async listDrafts(): Promise<StorageResult<LibraryListing>> {
    return this.library.listDrafts();
  }

  async loadDraft(id: string): Promise<StorageResult<StoredArtwork>> {
    return this.library.loadDraft(id);
  }

  async saveDraft(
    document: PixelDocument,
    baseRevision: string | null,
  ): Promise<StorageResult<void>> {
    return this.library.saveDraft(document, baseRevision);
  }

  async clearDraft(id: string): Promise<StorageResult<void>> {
    return this.library.clearDraft(id);
  }
}

export function createBrowserStore(): ArtworkStore | string {
  const library = LocalPixelLibrary.fromWindow();
  return library instanceof LocalPixelLibrary ? new BrowserArtworkStore(library) : library.error;
}
