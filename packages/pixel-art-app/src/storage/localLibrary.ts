import {
  MAX_DOCUMENT_JSON_LENGTH,
  PixelDocument,
  PixelDocumentError,
  assertPixelDocument,
  serializePixelDocument,
} from '../domain';
import { PixelArtError } from '../i18n/PixelArtError';

const PREFIX = 'pixel-art:v1:';
const DOCUMENT_PREFIX = `${PREFIX}doc:`;
const DRAFT_PREFIX = `${PREFIX}draft:`;
const REVISION_PATTERN = /^[a-z0-9-]{1,80}$/;

/** A saved artwork's summary in a listing. */
export interface LibraryEntry {
  /** The artwork id. */
  id: string;
  /** The display name. */
  name: string;
  /** The width, in pixels. */
  width: number;
  /** The height, in pixels. */
  height: number;
}

/** A listing of saved artwork or drafts. */
export interface LibraryListing {
  /** The entries that decoded, sorted by name, then id. */
  entries: LibraryEntry[];
  /** The full storage keys of entries that could not be read or decoded. */
  invalidKeys: string[];
}

/** A document with the revision used to detect conflicting writes. */
export interface RevisionedDocument {
  /** The artwork. */
  document: PixelDocument;
  /**
   * For saved artwork: its current revision. For drafts: the saved revision the edits
   * started from, or `null` if the artwork was never saved.
   */
  revision: string | null;
}

/** The outcome of a storage operation, which never throws. */
export type StorageResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      /** The English reason. */
      error: string;
      /** The failure code, such as `'conflict'`. */
      code?: string;
      /** The reason as a message the editor translates, when it has one. */
      localized?: PixelArtError;
    };

/** An error thrown when a write would overwrite or delete newer artwork. */
export class StorageConflictError extends PixelArtError {
  /** The failure code reported in {@link StorageResult}, always `'conflict'`. */
  readonly code = 'conflict';
}

/**
 * Returns the error as a message the editor can translate, turning a full browser store into
 * `storageFull`. Other errors have no translation and show their own text.
 */
function localize(error: unknown): PixelArtError | undefined {
  if (error instanceof PixelArtError) return error;
  if (error instanceof DOMException && /quota/i.test(error.name))
    return new PixelArtError('storageFull');
  return undefined;
}

/** Returns an English message for a storage or validation error. */
function describe(error: unknown): string {
  if (error instanceof PixelDocumentError) return error.errors.join('; ');
  return localize(error)?.message ?? (error instanceof Error ? error.message : String(error));
}

/** Runs storage work, returning its value or a failure with `code` set for conflicts. */
function attempt<T>(work: () => T): StorageResult<T> {
  try {
    return { ok: true, value: work() };
  } catch (error) {
    const localized = localize(error);
    return {
      ok: false,
      error: describe(error),
      ...(localized ? { localized } : {}),
      ...(error instanceof StorageConflictError ? { code: error.code } : {}),
    };
  }
}

/** Returns a new random revision, such as `r-lx2k9c1a-4f7h2k9p`. */
function newRevision(): string {
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Returns the stored text for a document and its revision. */
function encode(entry: RevisionedDocument): string {
  return `{"revision":${JSON.stringify(entry.revision)},"document":${serializePixelDocument(entry.document)}}`;
}

/**
 * Parses and validates stored text.
 *
 * @param text - The stored text, or `null` if the key is missing.
 * @param id - The id the document must have.
 * @param missing - The error for missing text: `artworkNotFound` or `draftNotFound`. Defaults
 * to `artworkNotFound`.
 * @returns The document and its revision.
 * @throws `PixelArtError` if the text is missing, too large, malformed or for another id, or
 * `PixelDocumentError` if the document is invalid.
 */
function decode(
  text: string | null,
  id: string,
  missing: 'artworkNotFound' | 'draftNotFound' = 'artworkNotFound',
): RevisionedDocument {
  if (text === null) throw new PixelArtError(missing, { id });
  if (text.length > MAX_DOCUMENT_JSON_LENGTH + 200) throw new PixelArtError('storedTooLarge');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PixelArtError('storedMalformed');
  }
  if (typeof parsed !== 'object' || parsed === null) throw new PixelArtError('storedMalformed');
  const { revision, document, ...rest } = parsed as Record<string, unknown>;
  if (Object.keys(rest).length > 0) throw new PixelArtError('storedUnknownFields');
  if (revision !== null && !(typeof revision === 'string' && REVISION_PATTERN.test(revision)))
    throw new PixelArtError('storedRevision');
  const valid = assertPixelDocument(document);
  if (valid.id !== id) throw new PixelArtError('storedIdMismatch');
  return { document: valid, revision };
}

/**
 * Saved artwork and drafts kept in browser storage under `pixel-art:v1:doc:<id>` and
 * `pixel-art:v1:draft:<id>`. Methods never throw; they return a {@link StorageResult}.
 */
export class LocalPixelLibrary {
  private readonly storage: Storage;

  /** Creates a library over a storage area, such as `localStorage`. */
  constructor(storage: Storage) {
    this.storage = storage;
  }

  /**
   * Creates a library over `window.localStorage`, or returns why it is unavailable.
   *
   * @returns The library, or an error whose `values.detail` is the browser's reason.
   */
  static fromWindow(): LocalPixelLibrary | PixelArtError {
    try {
      return new LocalPixelLibrary(window.localStorage);
    } catch (error) {
      return new PixelArtError('storageUnavailable', { detail: describe(error) });
    }
  }

  /** Lists saved artwork. */
  list(): StorageResult<LibraryListing> {
    return this.listPrefix(DOCUMENT_PREFIX);
  }

  /** Loads saved artwork with its revision. */
  load(id: string): StorageResult<RevisionedDocument> {
    return attempt(() => decode(this.storage.getItem(`${DOCUMENT_PREFIX}${id}`), id));
  }

  /**
   * Saves artwork under a new revision, failing with code `'conflict'` if the stored
   * revision is not `expectedRevision`.
   *
   * @param document - The artwork to save.
   * @param expectedRevision - The revision the edits started from, or `null` to only create
   * new artwork.
   */
  save(
    document: PixelDocument,
    expectedRevision: string | null,
  ): StorageResult<RevisionedDocument> {
    return attempt(() => {
      const key = `${DOCUMENT_PREFIX}${document.id}`;
      const existing = this.storage.getItem(key);
      const current = existing === null ? null : decode(existing, document.id).revision;
      if (existing !== null && expectedRevision === null)
        throw new StorageConflictError('alreadyExists', { id: document.id });
      if (existing === null && expectedRevision !== null)
        throw new StorageConflictError('deletedSinceOpened');
      if (existing !== null && current !== expectedRevision)
        throw new StorageConflictError('changedSinceEdits');
      const entry = { document, revision: newRevision() };
      this.storage.setItem(key, encode(entry));
      return entry;
    });
  }

  /**
   * Deletes saved artwork if it is still at `expectedRevision`, failing with code
   * `'conflict'` otherwise. Succeeds if the artwork does not exist.
   */
  remove(id: string, expectedRevision: string | null): StorageResult<void> {
    return attempt(() => {
      const key = `${DOCUMENT_PREFIX}${id}`;
      const existing = this.storage.getItem(key);
      if (existing === null) return;
      if (decode(existing, id).revision !== expectedRevision)
        throw new StorageConflictError('changedBeforeDelete');
      this.storage.removeItem(key);
    });
  }

  /**
   * Saves unsaved edits as the artwork's draft, replacing any earlier draft.
   *
   * @param document - The edited artwork.
   * @param baseRevision - The saved revision the edits started from, or `null` if new.
   */
  saveDraft(document: PixelDocument, baseRevision: string | null): StorageResult<void> {
    return attempt(() =>
      this.storage.setItem(
        `${DRAFT_PREFIX}${document.id}`,
        encode({ document, revision: baseRevision }),
      ),
    );
  }

  /** Lists drafts. */
  listDrafts(): StorageResult<LibraryListing> {
    return this.listPrefix(DRAFT_PREFIX);
  }

  /** Loads a draft with the revision its edits started from. */
  loadDraft(id: string): StorageResult<RevisionedDocument> {
    return attempt(() => decode(this.storage.getItem(`${DRAFT_PREFIX}${id}`), id, 'draftNotFound'));
  }

  /** Deletes an artwork's draft, if any. */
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
