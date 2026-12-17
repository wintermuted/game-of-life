import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  PixelDocument,
  PixelDocumentError,
  assertPixelDocument,
  isValidDocumentId,
  parsePixelDocument,
  serializePixelDocument,
} from '../src/domain';
import { ArtworkFiles, CanvasFault, contentRevision } from './files';

export interface ArtworkSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  revision: string;
}

export interface ArtworkListing {
  entries: ArtworkSummary[];
  invalidKeys: string[];
}

export interface StoredArtwork {
  document: PixelDocument;
  revision: string | null;
  // Set when the write committed but follow-up cleanup (draft removal) did not.
  warning?: string;
}

export interface PanelState {
  instanceId: string;
  token: string;
  documentId: string | null;
  dirty: boolean;
  revision: string | null;
  // The artwork id this panel holds the single writable lease for.
  owns: string | null;
  // Revision of the last draft text this panel wrote, so saves clear only that draft.
  lastDraft: { id: string; revision: string } | null;
  lastSeen: number;
  connections: number;
}

export type ArtworkEvent =
  | { type: 'asset-changed'; id: string; revision: string | null; origin: string }
  | { type: 'drafts-changed' }
  | { type: 'pause'; requestId: string; id: string; connection: string }
  | { type: 'resume'; requestId: string };

export interface PanelConnection {
  connection: string;
  close: () => void;
}

export type WriteOrigin = { kind: 'agent' } | { kind: 'panel'; panel: PanelState };

interface Options {
  now?: () => number;
  staleAfterMs?: number;
  pauseTimeoutMs?: number;
}

interface PendingPause {
  panel: PanelState;
  id: string;
  // Each event-stream connection of the panel open at pause time must answer exactly
  // once; any dirty answer wins, and a connection that drops first leaves state unknown.
  awaiting: Set<string>;
  dirty: boolean;
  resolve: (ack: { dirty: boolean; documentId: unknown } | null) => void;
}

interface Stream {
  panel: PanelState;
  write: (event: ArtworkEvent) => void;
}

const REVISION_PATTERN = /^[a-f0-9]{32}$/;

function isRevision(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && REVISION_PATTERN.test(value));
}

function decodeDocument(text: string, id: string): PixelDocument {
  const document = parsePixelDocument(text);
  if (document.id !== id) throw new CanvasFault('invalid_artwork', 'File name and id differ.');
  return document;
}

function asFault(error: unknown): CanvasFault {
  if (error instanceof CanvasFault) return error;
  if (error instanceof PixelDocumentError)
    return new CanvasFault('invalid_artwork', error.errors.join('; '));
  return new CanvasFault(
    'internal_error',
    error instanceof Error ? error.message : String(error),
    500,
  );
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// The single coordinator through which canvas panels (HTTP) and agent actions read and
// write. One serial queue orders every write, each artwork id has at most one writable
// panel, and agent writes pause that panel and require a fresh clean acknowledgement.
export class ArtworkCoordinator {
  readonly files: ArtworkFiles;
  readonly panels = new Map<string, PanelState>();
  private readonly listeners = new Map<(event: ArtworkEvent) => void, string | null>();
  private readonly pauses = new Map<string, PendingPause>();
  private readonly streams = new Map<string, Stream>();
  private readonly now: () => number;
  private readonly staleAfterMs: number;
  private readonly pauseTimeoutMs: number;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    files: ArtworkFiles,
    { now = Date.now, staleAfterMs = 15_000, pauseTimeoutMs = 3_000 }: Options = {},
  ) {
    this.files = files;
    this.now = now;
    this.staleAfterMs = staleAfterMs;
    this.pauseTimeoutMs = pauseTimeoutMs;
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next.catch((error) => {
      throw asFault(error);
    });
  }

  // Read-then-write work outside artwork saves (such as exports) joins the same queue.
  exclusive<T>(work: () => Promise<T>): Promise<T> {
    return this.serial(work);
  }

  // target limits delivery to one panel's event stream.
  subscribe(listener: (event: ArtworkEvent) => void, target: string | null = null): () => void {
    this.listeners.set(listener, target);
    return () => this.listeners.delete(listener);
  }

  private emit(event: ArtworkEvent, target: string | null = null): void {
    for (const [listener, panel] of this.listeners)
      if (target === null || panel === target) listener(event);
  }

  // Registers one event-stream connection for a panel under a server-assigned id that
  // pause acknowledgements must quote.
  connect(panel: PanelState, write: (event: ArtworkEvent) => void): PanelConnection {
    const connection = randomUUID();
    this.streams.set(connection, { panel, write });
    const unsubscribe = this.subscribe(write, panel.instanceId);
    panel.connections += 1;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      unsubscribe();
      this.streams.delete(connection);
      panel.connections = Math.max(0, panel.connections - 1);
      for (const [requestId, pending] of this.pauses)
        if (pending.awaiting.has(connection)) {
          this.pauses.delete(requestId);
          pending.resolve(null);
        }
    };
    return { connection, close };
  }

  openPanel(instanceId: string, documentId: string | null = null): PanelState {
    if (documentId !== null && !isValidDocumentId(documentId))
      throw new CanvasFault('invalid_id', 'documentId is malformed.');
    const existing = this.panels.get(instanceId);
    if (existing) {
      if (documentId) existing.documentId = documentId;
      return existing;
    }
    const panel: PanelState = {
      instanceId,
      token: randomBytes(24).toString('hex'),
      documentId,
      dirty: false,
      revision: null,
      owns: null,
      lastDraft: null,
      lastSeen: this.now(),
      connections: 0,
    };
    this.panels.set(instanceId, panel);
    return panel;
  }

  closePanel(instanceId: string): number {
    const panel = this.panels.get(instanceId);
    this.panels.delete(instanceId);
    for (const [requestId, pending] of this.pauses)
      if (pending.panel === panel) {
        this.pauses.delete(requestId);
        pending.resolve({ dirty: true, documentId: null });
      }
    return this.panels.size;
  }

  authorize(instanceId: unknown, token: unknown): PanelState {
    const panel = typeof instanceId === 'string' ? this.panels.get(instanceId) : undefined;
    const expected = Buffer.from(panel?.token ?? '');
    const given = Buffer.from(typeof token === 'string' ? token : '');
    if (!panel || expected.length !== given.length || !timingSafeEqual(expected, given))
      throw new CanvasFault('unauthorized', 'This canvas panel is closed or not authorized.', 401);
    panel.lastSeen = this.now();
    return panel;
  }

  isStale(panel: PanelState): boolean {
    return panel.connections === 0 || this.now() - panel.lastSeen > this.staleAfterMs;
  }

  ownerOf(id: string): PanelState | undefined {
    for (const panel of this.panels.values()) if (panel.owns === id) return panel;
    return undefined;
  }

  // A disconnected owner keeps its lease (its iframe may still hold unsaved edits) until
  // its panel is closed, so nobody else can overwrite its draft.
  private claim(panel: PanelState, id: string): boolean {
    const owner = this.ownerOf(id);
    if (owner && owner !== panel) return false;
    panel.owns = id;
    return true;
  }

  private requireLease(panel: PanelState, id: string): void {
    if (!this.claim(panel, id))
      throw new CanvasFault(
        'not_owner',
        'Another canvas panel is editing this artwork; this panel is read-only for it. Save as a copy instead.',
        423,
      );
  }

  reportPanel(panel: PanelState, state: Record<string, unknown>): { writable: boolean } {
    const { documentId, dirty, revision } = state;
    if (!isValidDocumentId(documentId) || typeof dirty !== 'boolean' || !isRevision(revision))
      throw new CanvasFault('invalid_input', 'Panel state is malformed.');
    Object.assign(panel, { documentId, dirty, revision, lastSeen: this.now() });
    if (panel.owns !== documentId) panel.owns = null;
    return { writable: this.claim(panel, documentId) };
  }

  acknowledgePause(panel: PanelState, input: Record<string, unknown>): void {
    const { requestId, dirty, documentId, connection } = input;
    const pending = typeof requestId === 'string' ? this.pauses.get(requestId) : undefined;
    if (
      !pending ||
      pending.panel !== panel ||
      typeof dirty !== 'boolean' ||
      typeof connection !== 'string' ||
      !pending.awaiting.has(connection)
    )
      throw new CanvasFault(
        'invalid_input',
        'Unknown, duplicate or malformed pause acknowledgement.',
      );
    pending.awaiting.delete(connection);
    pending.dirty ||= dirty || documentId !== pending.id;
    if (pending.awaiting.size > 0) return;
    this.pauses.delete(requestId as string);
    pending.resolve({ dirty: pending.dirty, documentId: pending.id });
  }

  // Pauses the owning panel's editing and waits for its current state, so an agent write
  // cannot race an in-progress stroke the heartbeat has not reported yet.
  private async pauseOwner(id: string): Promise<(() => void) | null> {
    const owner = this.ownerOf(id);
    if (!owner) return null;
    const clients = [...this.streams].filter(([, stream]) => stream.panel === owner);
    if (this.isStale(owner) || clients.length === 0)
      throw new CanvasFault(
        'panel_stale',
        'A canvas panel editing this artwork is disconnected; its edit state is unknown.',
        409,
      );
    const requestId = randomUUID();
    const resume = () => this.emit({ type: 'resume', requestId }, owner.instanceId);
    const ack = await new Promise<{ dirty: boolean; documentId: unknown } | null>((resolve) => {
      const timer = setTimeout(() => {
        this.pauses.delete(requestId);
        resolve(null);
      }, this.pauseTimeoutMs);
      this.pauses.set(requestId, {
        panel: owner,
        id,
        awaiting: new Set(clients.map(([connection]) => connection)),
        dirty: false,
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
      });
      for (const [connection, stream] of clients)
        stream.write({ type: 'pause', requestId, id, connection });
    });
    if (!ack) {
      resume();
      throw new CanvasFault(
        'panel_stale',
        'The canvas panel editing this artwork did not respond; its edit state is unknown.',
        409,
      );
    }
    if (ack.dirty || ack.documentId !== id) {
      resume();
      throw new CanvasFault(
        'panel_dirty',
        'A canvas panel has unsaved edits to this artwork; save or discard them first.',
        409,
      );
    }
    return resume;
  }

  async list(): Promise<ArtworkListing> {
    const entries: ArtworkSummary[] = [];
    const invalidKeys: string[] = [];
    for (const id of await this.files.listIds(false)) {
      try {
        const text = await this.files.read(id);
        if (text === null) continue;
        const { name, width, height } = decodeDocument(text, id);
        entries.push({ id, name, width, height, revision: contentRevision(text) });
      } catch {
        invalidKeys.push(id);
      }
    }
    entries.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    return { entries, invalidKeys };
  }

  async read(id: string): Promise<StoredArtwork> {
    try {
      const text = await this.files.read(id);
      if (text === null) throw new CanvasFault('not_found', `No artwork with id ${id}.`, 404);
      return { document: decodeDocument(text, id), revision: contentRevision(text) };
    } catch (error) {
      throw asFault(error);
    }
  }

  save(input: unknown, expectedRevision: unknown, origin: WriteOrigin): Promise<StoredArtwork> {
    return this.serial(async () => {
      const document = assertPixelDocument(input);
      if (!isRevision(expectedRevision))
        throw new CanvasFault('invalid_input', 'expectedRevision is malformed.');
      const text = serializePixelDocument(document);
      if (origin.kind === 'panel') this.requireLease(origin.panel, document.id);
      const resume = origin.kind === 'agent' ? await this.pauseOwner(document.id) : null;
      const revision = contentRevision(text);
      try {
        if (expectedRevision === null) {
          await this.files.write(document.id, text, 'create');
        } else {
          const current = await this.files.read(document.id);
          if (current === null)
            throw new CanvasFault('conflict', 'The artwork was deleted since it was read.', 409);
          if (contentRevision(current) !== expectedRevision)
            throw new CanvasFault('conflict', 'The artwork changed since these edits began.', 409);
          await this.files.write(document.id, text, 'replace');
        }
        // Delivered before resume, so the paused owner reloads before it can edit again.
        const writer = origin.kind === 'agent' ? 'agent' : origin.panel.instanceId;
        this.emit({ type: 'asset-changed', id: document.id, revision, origin: writer });
      } finally {
        resume?.();
      }
      const result: StoredArtwork = { document, revision };
      // Agent writes leave recovery drafts alone; a panel save clears only the draft it wrote.
      if (origin.kind === 'panel') {
        const warning = await this.clearOwnDraft(origin.panel, document.id);
        if (warning) result.warning = warning;
      }
      return result;
    });
  }

  private async clearOwnDraft(panel: PanelState, id: string): Promise<string | undefined> {
    const mine = panel.lastDraft;
    if (!mine || mine.id !== id) return undefined;
    try {
      const text = await this.files.read(id, true);
      if (text !== null && contentRevision(text) === mine.revision) {
        await this.files.remove(id, true);
        this.emit({ type: 'drafts-changed' });
      }
      panel.lastDraft = null;
      return undefined;
    } catch (error) {
      return `Saved, but its recovery draft could not be removed: ${describe(error)}`;
    }
  }

  remove(id: string, expectedRevision: unknown, panel: PanelState): Promise<void> {
    return this.serial(async () => {
      if (this.ownerOf(id) && this.ownerOf(id) !== panel)
        throw new CanvasFault('not_owner', 'Another canvas panel is editing this artwork.', 423);
      const current = await this.files.read(id);
      if (current === null) return;
      if (contentRevision(current) !== expectedRevision)
        throw new CanvasFault('conflict', 'The artwork changed; reopen it before deleting.', 409);
      await this.files.remove(id);
      this.emit({ type: 'asset-changed', id, revision: null, origin: panel.instanceId });
    });
  }

  async listDrafts(): Promise<ArtworkListing> {
    const entries: ArtworkSummary[] = [];
    const invalidKeys: string[] = [];
    for (const id of await this.files.listIds(true)) {
      try {
        const draft = await this.readDraft(id);
        const { name, width, height } = draft.document;
        entries.push({ id, name, width, height, revision: draft.revision ?? '' });
      } catch {
        invalidKeys.push(id);
      }
    }
    return { entries, invalidKeys };
  }

  async readDraft(id: string): Promise<StoredArtwork> {
    try {
      const text = await this.files.read(id, true);
      if (text === null) throw new CanvasFault('not_found', `No draft for ${id}.`, 404);
      const parsed: unknown = JSON.parse(text);
      const { baseRevision, document, ...rest } = (parsed ?? {}) as Record<string, unknown>;
      if (Object.keys(rest).length > 0 || !isRevision(baseRevision))
        throw new CanvasFault('invalid_artwork', 'Draft is malformed.');
      const valid = assertPixelDocument(document);
      if (valid.id !== id) throw new CanvasFault('invalid_artwork', 'Draft id differs.');
      return { document: valid, revision: baseRevision };
    } catch (error) {
      throw asFault(error);
    }
  }

  saveDraft(panel: PanelState, input: unknown, baseRevision: unknown): Promise<void> {
    return this.serial(async () => {
      const document = assertPixelDocument(input);
      if (!isRevision(baseRevision))
        throw new CanvasFault('invalid_input', 'baseRevision is malformed.');
      this.requireLease(panel, document.id);
      const text = `{"baseRevision":${JSON.stringify(baseRevision)},"document":${serializePixelDocument(document)}}\n`;
      await this.files.write(document.id, text, 'replace', true);
      panel.lastDraft = { id: document.id, revision: contentRevision(text) };
      this.emit({ type: 'drafts-changed' });
    });
  }

  clearDraft(panel: PanelState, id: string): Promise<void> {
    return this.serial(async () => {
      this.requireLease(panel, id);
      await this.files.remove(id, true);
      if (panel.lastDraft?.id === id) panel.lastDraft = null;
      this.emit({ type: 'drafts-changed' });
    });
  }
}
