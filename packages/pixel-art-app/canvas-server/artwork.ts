// The canvas server's artwork types and the helpers its coordinator uses to read files and
// report failures.

import { ErrorData, PixelDocument, PixelDocumentError, parsePixelDocument } from '../src/domain';
import { PixelArtError } from '../src/i18n/PixelArtError';
import { CanvasFault } from './files';

/** A saved artwork in a listing. */
export interface ArtworkSummary {
  /** The artwork id. */ id: string;
  /** The display name. */ name: string;
  /** The width, in pixels. */ width: number;
  /** The height, in pixels. */ height: number;
  /** The file revision, or for drafts the base revision (`''` if none). */ revision: string;
}

/** The readable artwork or drafts, sorted by name for saved artwork. */
export interface ArtworkListing {
  /** The artwork that decoded. */ entries: ArtworkSummary[];
  /** The ids of files that could not be read or decoded. */ invalidKeys: string[];
}

/** A warning about a write that committed: a message the panel translates, and English text. */
export interface ArtworkWarning extends ErrorData {
  /** The English text, with the underlying error's detail. */ message: string;
}

/** An artwork document with the revision it was read or saved at. */
export interface StoredArtwork {
  /** The artwork. */ document: PixelDocument;
  /** The revision, or a draft's base revision (`null` if new). */ revision: string | null;
  /** Set when the write committed but draft cleanup did not. */ warning?: ArtworkWarning;
}

/** The server's view of one open canvas panel. */
export interface PanelState {
  /** The panel's instance id, chosen by the agent. */ instanceId: string;
  /** The bearer token that authorizes the panel's requests, 48 hex digits. */ token: string;
  /** The artwork the panel shows, or `null` before one is chosen. */ documentId: string | null;
  /** Whether the panel last reported unsaved edits. */ dirty: boolean;
  /** The revision the panel reported editing from (`null` if new). */ revision: string | null;
  /** The artwork id this panel holds the single writable lease for. */ owns: string | null;
  /** The last draft this panel wrote, so saves clear only that draft. */
  lastDraft: { id: string; revision: string } | null;
  /** When the panel last authenticated or reported, in epoch milliseconds. */ lastSeen: number;
  /** The number of open event-stream connections. */ connections: number;
}

/** An event sent to panels; `asset-changed` has `revision: null` when artwork is deleted. */
export type ArtworkEvent =
  | { type: 'asset-changed'; id: string; revision: string | null; origin: string }
  | { type: 'drafts-changed' }
  | { type: 'pause'; requestId: string; id: string; connection: string }
  | { type: 'resume'; requestId: string };

/** A registered event-stream connection. */
export interface PanelConnection {
  /** The server-assigned id that pause acknowledgements quote. */ connection: string;
  /** Unregisters the connection. Safe to call more than once. */ close: () => void;
}

/** Who is writing: an agent tool call or a panel's HTTP request. */
export type WriteOrigin = { kind: 'agent' } | { kind: 'panel'; panel: PanelState };

const REVISION_PATTERN = /^[a-f0-9]{32}$/;

/** Returns whether a value is `null` (create-only) or a 32-digit lowercase hex revision. */
export function isRevision(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && REVISION_PATTERN.test(value));
}

/**
 * Parses artwork file text.
 *
 * @throws `PixelDocumentError` if the text is not a valid document, or `CanvasFault`
 * `'invalid_artwork'` if its id differs from the file name.
 */
export function decodeDocument(text: string, id: string): PixelDocument {
  const document = parsePixelDocument(text);
  if (document.id !== id)
    throw new CanvasFault('invalid_artwork', new PixelArtError('fileIdMismatch'));
  return document;
}

/**
 * Converts an error to a {@link CanvasFault}: an invalid document becomes `'invalid_artwork'`
 * with its translatable problems, and unknown errors become `'internal_error'` (500).
 */
export function asFault(error: unknown): CanvasFault {
  if (error instanceof CanvasFault) return error;
  if (error instanceof PixelDocumentError) return new CanvasFault('invalid_artwork', error);
  return new CanvasFault(
    'internal_error',
    error instanceof Error ? error.message : String(error),
    500,
  );
}

/** Returns an error's message, or the value as text. */
export function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
