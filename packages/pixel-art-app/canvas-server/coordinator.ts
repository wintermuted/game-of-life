import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  assertPixelDocument,
  isValidDocumentId,
  serializePixelDocument,
  toErrorData,
} from '../src/domain';
import { PixelArtError } from '../src/i18n/PixelArtError';
import {
  ArtworkEvent,
  ArtworkListing,
  ArtworkSummary,
  ArtworkWarning,
  PanelConnection,
  PanelState,
  StoredArtwork,
  WriteOrigin,
  asFault,
  decodeDocument,
  describe,
  isRevision,
} from './artwork';
import { ArtworkFiles, CanvasFault, contentRevision } from './files';

export type {
  ArtworkEvent,
  ArtworkListing,
  ArtworkSummary,
  ArtworkWarning,
  PanelConnection,
  PanelState,
  StoredArtwork,
  WriteOrigin,
} from './artwork';

/** Settings for {@link ArtworkCoordinator}, mostly for tests. */
interface Options {
  /** Returns the time, in epoch ms. Defaults to `Date.now`. */ now?: () => number;
  /** How long a silent panel stays fresh, in ms. Defaults to 15,000. */ staleAfterMs?: number;
  /** How long to await pause answers, in ms. Defaults to 3,000. */ pauseTimeoutMs?: number;
}

/** A pause request waiting for a panel's acknowledgements. */
interface PendingPause {
  /** The paused panel. */ panel: PanelState;
  /** The artwork the agent is writing. */ id: string;
  /** Connections open at pause time; each must answer once, and a dropped one fails it. */
  awaiting: Set<string>;
  /** Whether any answer so far was dirty or showed other artwork. */ dirty: boolean;
  /** Called with the combined answer, or `null` if the panel's state is unknown. */
  resolve: (ack: { dirty: boolean; documentId: unknown } | null) => void;
}

/** An open event stream. */
interface Stream {
  /** The panel it belongs to. */ panel: PanelState;
  /** Sends an event down the stream. */ write: (event: ArtworkEvent) => void;
}

/**
 * The single coordinator for panel (HTTP) and agent reads and writes. One serial queue orders
 * writes, each artwork has at most one writable panel, and agent writes pause it for a clean ack.
 */
export class ArtworkCoordinator {
  /** The artwork file store. */ readonly files: ArtworkFiles;
  /** The open panels, by instance id. */ readonly panels = new Map<string, PanelState>();
  private readonly listeners = new Map<(event: ArtworkEvent) => void, string | null>();
  private readonly pauses = new Map<string, PendingPause>();
  private readonly streams = new Map<string, Stream>();
  private readonly now: () => number;
  private readonly staleAfterMs: number;
  private readonly pauseTimeoutMs: number;
  private queue: Promise<unknown> = Promise.resolve();

  /** Creates a coordinator over a file store; options default to 15 s staleness, 3 s pauses. */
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

  /** Runs read-then-write work outside artwork saves (such as exports) in the same queue. */
  exclusive<T>(work: () => Promise<T>): Promise<T> {
    return this.serial(work);
  }

  /** Adds an event listener and returns its unsubscribe; `target` limits it to one panel. */
  subscribe(listener: (event: ArtworkEvent) => void, target: string | null = null): () => void {
    this.listeners.set(listener, target);
    return () => this.listeners.delete(listener);
  }

  private emit(event: ArtworkEvent, target: string | null = null): void {
    for (const [listener, panel] of this.listeners)
      if (target === null || panel === target) listener(event);
  }

  /** Registers a panel's event stream under an id that pause acknowledgements must quote. */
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

  /** Opens a panel, or returns the open one, moved to `documentId` if one is given. */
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

  /** Closes a panel, failing its pending pauses as dirty, and returns how many stay open. */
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

  /** Returns the panel a token belongs to and marks it seen; throws `unauthorized` (401). */
  authorize(instanceId: unknown, token: unknown): PanelState {
    const panel = typeof instanceId === 'string' ? this.panels.get(instanceId) : undefined;
    const expected = Buffer.from(panel?.token ?? '');
    const given = Buffer.from(typeof token === 'string' ? token : '');
    if (!panel || expected.length !== given.length || !timingSafeEqual(expected, given))
      throw new CanvasFault('unauthorized', new PixelArtError('canvasUnauthorized'), 401);
    panel.lastSeen = this.now();
    return panel;
  }

  /** Returns whether a panel has no event stream or has not been seen recently. */
  isStale(panel: PanelState): boolean {
    return panel.connections === 0 || this.now() - panel.lastSeen > this.staleAfterMs;
  }

  /** Returns the panel holding the writable lease for an artwork, if any. */
  ownerOf(id: string): PanelState | undefined {
    for (const panel of this.panels.values()) if (panel.owns === id) return panel;
    return undefined;
  }

  /** A disconnected owner keeps its lease (it may hold unsaved edits) until its panel closes. */
  private claim(panel: PanelState, id: string): boolean {
    const owner = this.ownerOf(id);
    if (owner && owner !== panel) return false;
    panel.owns = id;
    return true;
  }

  private requireLease(panel: PanelState, id: string): void {
    if (!this.claim(panel, id))
      throw new CanvasFault('not_owner', new PixelArtError('notOwner'), 423);
  }

  /** Records a panel's reported state and returns whether it holds the artwork's lease. */
  reportPanel(panel: PanelState, state: Record<string, unknown>): { writable: boolean } {
    const { documentId, dirty, revision } = state;
    if (!isValidDocumentId(documentId) || typeof dirty !== 'boolean' || !isRevision(revision))
      throw new CanvasFault('invalid_input', 'Panel state is malformed.');
    Object.assign(panel, { documentId, dirty, revision, lastSeen: this.now() });
    if (panel.owns !== documentId) panel.owns = null;
    return { writable: this.claim(panel, documentId) };
  }

  /** Records one connection's answer to a pause; throws `invalid_input` if unexpected. */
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

  /** Pauses the owner panel and waits for its state, so agent writes cannot race a stroke. */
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

  /** Lists saved artwork sorted by name, then id. */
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

  /** Reads saved artwork; throws `CanvasFault` `not_found` (404) if it does not exist. */
  async read(id: string): Promise<StoredArtwork> {
    try {
      const text = await this.files.read(id);
      if (text === null)
        throw new CanvasFault('not_found', new PixelArtError('artworkNotFound', { id }), 404);
      return { document: decodeDocument(text, id), revision: contentRevision(text) };
    } catch (error) {
      throw asFault(error);
    }
  }

  /** Saves artwork still at `expectedRevision` (`null` creates); agents pause the owner. */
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
            throw new CanvasFault('conflict', new PixelArtError('deletedSinceOpened'), 409);
          if (contentRevision(current) !== expectedRevision)
            throw new CanvasFault('conflict', new PixelArtError('changedSinceEdits'), 409);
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

  private async clearOwnDraft(panel: PanelState, id: string): Promise<ArtworkWarning | undefined> {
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
      return {
        ...toErrorData(new PixelArtError('draftNotRemoved')),
        message: `Saved, but its recovery draft could not be removed: ${describe(error)}`,
      };
    }
  }

  /** Deletes artwork still at `expectedRevision`; does nothing if it is already gone. */
  remove(id: string, expectedRevision: unknown, panel: PanelState): Promise<void> {
    return this.serial(async () => {
      if (this.ownerOf(id) && this.ownerOf(id) !== panel)
        throw new CanvasFault('not_owner', new PixelArtError('notOwnerDelete'), 423);
      const current = await this.files.read(id);
      if (current === null) return;
      if (contentRevision(current) !== expectedRevision)
        throw new CanvasFault('conflict', new PixelArtError('changedBeforeDelete'), 409);
      await this.files.remove(id);
      this.emit({ type: 'asset-changed', id, revision: null, origin: panel.instanceId });
    });
  }

  /** Lists panel drafts, each with its base revision. */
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

  /** Reads a draft with its base revision; throws `CanvasFault` `not_found` (404) if none. */
  async readDraft(id: string): Promise<StoredArtwork> {
    try {
      const text = await this.files.read(id, true);
      if (text === null)
        throw new CanvasFault('not_found', new PixelArtError('draftNotFound', { id }), 404);
      const malformed = new CanvasFault('invalid_artwork', new PixelArtError('draftMalformed'));
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw malformed;
      }
      const { baseRevision, document, ...rest } = (parsed ?? {}) as Record<string, unknown>;
      if (Object.keys(rest).length > 0 || !isRevision(baseRevision)) throw malformed;
      const valid = assertPixelDocument(document);
      if (valid.id !== id)
        throw new CanvasFault('invalid_artwork', new PixelArtError('draftIdMismatch'));
      return { document: valid, revision: baseRevision };
    } catch (error) {
      throw asFault(error);
    }
  }

  /** Writes a panel's recovery draft; throws `not_owner` (423) without the artwork's lease. */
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

  /** Deletes an artwork's draft; throws `not_owner` (423) without the artwork's lease. */
  clearDraft(panel: PanelState, id: string): Promise<void> {
    return this.serial(async () => {
      this.requireLease(panel, id);
      await this.files.remove(id, true);
      if (panel.lastDraft?.id === id) panel.lastDraft = null;
      this.emit({ type: 'drafts-changed' });
    });
  }
}
