import {
  MAX_DOCUMENT_JSON_LENGTH,
  PixelDocument,
  PixelDocumentError,
  assertPixelDocument,
  serializePixelDocument,
} from '../domain';

const PREFIX = 'pixel-art:v1:';
const DOCUMENT_PREFIX = `${PREFIX}doc:`;
const DRAFT_PREFIX = `${PREFIX}draft:`;
const REVISION_PATTERN = /^[a-z0-9-]{1,80}$/;

export interface LibraryEntry {
  id: string;
  name: string;
  width: number;
  height: number;
}

export interface LibraryListing {
  entries: LibraryEntry[];
  invalidKeys: string[];
}

export interface RevisionedDocument {
  document: PixelDocument;
  // For saved artwork: its current revision. For drafts: the saved revision the edits started from.
  revision: string | null;
}

export type StorageResult<T> = { ok: true; value: T } | { ok: false; error: string; code?: string };

export class StorageConflictError extends Error {
  readonly code = 'conflict';
}

function describe(error: unknown): string {
  if (error instanceof PixelDocumentError) return error.errors.join('; ');
  if (error instanceof DOMException && /quota/i.test(error.name))
    return 'Browser storage is full. Export the JSON or free space, then retry.';
  return error instanceof Error ? error.message : String(error);
}

function attempt<T>(work: () => T): StorageResult<T> {
  try {
    return { ok: true, value: work() };
  } catch (error) {
    return {
      ok: false,
      error: describe(error),
      ...(error instanceof StorageConflictError ? { code: error.code } : {}),
    };
  }
}

function newRevision(): string {
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function encode(entry: RevisionedDocument): string {
  return `{"revision":${JSON.stringify(entry.revision)},"document":${serializePixelDocument(entry.document)}}`;
}

function decode(text: string | null, id: string): RevisionedDocument {
  if (text === null) throw new Error(`No stored artwork with id ${id}`);
  if (text.length > MAX_DOCUMENT_JSON_LENGTH + 200) throw new Error('Stored artwork is too large');
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null) throw new Error('Stored artwork is malformed');
  const { revision, document, ...rest } = parsed as Record<string, unknown>;
  if (Object.keys(rest).length > 0) throw new Error('Stored artwork has unknown fields');
  if (revision !== null && !(typeof revision === 'string' && REVISION_PATTERN.test(revision)))
    throw new Error('Stored artwork revision is malformed');
  const valid = assertPixelDocument(document);
  if (valid.id !== id) throw new Error('Stored artwork id does not match its key');
  return { document: valid, revision };
}

export class LocalPixelLibrary {
  private readonly storage: Storage;

  constructor(storage: Storage) {
    this.storage = storage;
  }

  static fromWindow(): LocalPixelLibrary | { ok: false; error: string } {
    try {
      return new LocalPixelLibrary(window.localStorage);
    } catch (error) {
      return { ok: false, error: `Browser storage is unavailable: ${describe(error)}` };
    }
  }

  list(): StorageResult<LibraryListing> {
    return this.listPrefix(DOCUMENT_PREFIX);
  }

  load(id: string): StorageResult<RevisionedDocument> {
    return attempt(() => decode(this.storage.getItem(`${DOCUMENT_PREFIX}${id}`), id));
  }

  // expectedRevision null means create-only; otherwise it must match the stored revision.
  save(
    document: PixelDocument,
    expectedRevision: string | null,
  ): StorageResult<RevisionedDocument> {
    return attempt(() => {
      const key = `${DOCUMENT_PREFIX}${document.id}`;
      const existing = this.storage.getItem(key);
      const current = existing === null ? null : decode(existing, document.id).revision;
      if (existing !== null && expectedRevision === null)
        throw new StorageConflictError(
          `Artwork ${document.id} already exists; not overwriting it.`,
        );
      if (existing === null && expectedRevision !== null)
        throw new StorageConflictError('The saved artwork was deleted since it was opened.');
      if (existing !== null && current !== expectedRevision)
        throw new StorageConflictError('The saved artwork changed since these edits began.');
      const entry = { document, revision: newRevision() };
      this.storage.setItem(key, encode(entry));
      return entry;
    });
  }

  remove(id: string, expectedRevision: string | null): StorageResult<void> {
    return attempt(() => {
      const key = `${DOCUMENT_PREFIX}${id}`;
      const existing = this.storage.getItem(key);
      if (existing === null) return;
      if (decode(existing, id).revision !== expectedRevision)
        throw new StorageConflictError('The saved artwork changed; reopen it before deleting.');
      this.storage.removeItem(key);
    });
  }

  saveDraft(document: PixelDocument, baseRevision: string | null): StorageResult<void> {
    return attempt(() =>
      this.storage.setItem(
        `${DRAFT_PREFIX}${document.id}`,
        encode({ document, revision: baseRevision }),
      ),
    );
  }

  listDrafts(): StorageResult<LibraryListing> {
    return this.listPrefix(DRAFT_PREFIX);
  }

  loadDraft(id: string): StorageResult<RevisionedDocument> {
    return attempt(() => decode(this.storage.getItem(`${DRAFT_PREFIX}${id}`), id));
  }

  clearDraft(id: string): StorageResult<void> {
    return attempt(() => this.storage.removeItem(`${DRAFT_PREFIX}${id}`));
  }

  private listPrefix(prefix: string): StorageResult<LibraryListing> {
    return attempt(() => {
      const entries: LibraryEntry[] = [];
      const invalidKeys: string[] = [];
      for (let index = 0; index < this.storage.length; index++) {
        const key = this.storage.key(index);
        if (!key?.startsWith(prefix)) continue;
        try {
          const { id, name, width, height } = decode(
            this.storage.getItem(key),
            key.slice(prefix.length),
          ).document;
          entries.push({ id, name, width, height });
        } catch {
          invalidKeys.push(key);
        }
      }
      entries.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
      return { entries, invalidKeys };
    });
  }
}
