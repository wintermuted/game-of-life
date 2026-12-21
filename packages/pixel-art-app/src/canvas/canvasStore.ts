import { PixelDocument } from '../domain';
import { PixelArtError } from '../i18n/PixelArtError';
import { LibraryListing, StorageResult } from '../storage/localLibrary';
import { ArtworkStore, SaveOptions, StoreEvent, StoredArtwork } from '../storage/store';

/** The time between state reports to the canvas server while subscribed, in milliseconds. */
export const HEARTBEAT_MS = 5_000;
/** The wait before reconnecting after the server's event stream drops, in milliseconds. */
export const RECONNECT_MS = 2_000;

const DISCONNECTED = new PixelArtError('canvasDisconnected');

/** The credentials and initial artwork for one canvas panel, read from the panel's URL. */
export interface CanvasSession {
  /** The id of the panel, sent with every request so the server can tell panels apart. */
  panel: string;
  /** The bearer token that authorizes the panel's requests to the canvas server. */
  token: string;
  /** The id of the artwork to open first, or `null` when the URL names none. */
  documentId: string | null;
}

/**
 * Reads the per-panel credentials from the URL the extension returned.
 *
 * The token is in the fragment so it never reaches server logs or Referer headers.
 *
 * @returns The session, or `null` if the URL has no `panel` query parameter or no `token` in its
 * fragment.
 */
export function readCanvasSession(location: Location): CanvasSession | null {
  const query = new URLSearchParams(location.search);
  const token = new URLSearchParams(location.hash.slice(1)).get('token');
  const panel = query.get('panel');
  if (!panel || !token) return null;
  return { panel, token, documentId: query.get('document') };
}

/** The `fetch` function the store makes requests with. */
type Fetch = typeof fetch;
/** What the panel tells the canvas server about the artwork it shows. */
interface PanelState {
  /** The id of the artwork the panel shows. */
  documentId: string;
  /** Whether the panel has edits that are not saved yet. */
  dirty: boolean;
  /** The saved revision the panel's edits started from, or `null` if the artwork is unsaved. */
  revision: string | null;
}

/**
 * Saves artwork and drafts through the canvas server's HTTP API, so they are written to the
 * worktree's `pixel-art/` folder, and streams changes made by other writers, such as agents.
 */
export class CanvasArtworkStore implements ArtworkStore {
  /** The kind of store: always `canvas`. */
  readonly kind = 'canvas' as const;
  private readonly session: CanvasSession;
  private readonly fetchImpl: Fetch;
  private readonly listeners = new Set<(event: StoreEvent) => void>();
  private stream: AbortController | null = null;
  private connection: string | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private lastState: PanelState | null = null;
  private reporting = false;
  private reportAgain = false;

  /**
   * Creates a store for one canvas panel. It doesn't connect until something subscribes.
   *
   * @param session - The panel's credentials.
   * @param fetchImpl - The function to make requests with. Defaults to the global `fetch`.
   */
  constructor(session: CanvasSession, fetchImpl: Fetch = (...args) => fetch(...args)) {
    this.session = session;
    this.fetchImpl = fetchImpl;
  }

  private headers(json: boolean): Record<string, string> {
    return {
      Authorization: `Bearer ${this.session.token}`,
      'X-Pixel-Panel': this.session.panel,
      ...(json ? { 'Content-Type': 'application/json' } : {}),
    };
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<StorageResult<T>> {
    try {
      const response = await this.fetchImpl(`/api/${path}`, {
        method,
        headers: this.headers(body !== undefined),
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => null)) as
        | T
        | { error?: { code?: string; message?: string } }
        | null;
      if (!response.ok) {
        const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
        if (error?.message) return { ok: false, code: error.code, error: error.message };
        const localized = new PixelArtError('canvasStatus', { status: response.status });
        return { ok: false, code: error?.code, error: localized.message, localized };
      }
      return { ok: true, value: payload as T };
    } catch (cause) {
      const localized = new PixelArtError('canvasUnreachable', {
        detail: cause instanceof Error ? cause.message : String(cause),
      });
      return { ok: false, code: 'offline', error: localized.message, localized };
    }
  }

  private static id(id: string): string {
    return encodeURIComponent(id);
  }

  /** Lists the saved artwork in the worktree's `pixel-art/` folder. */
  list(): Promise<StorageResult<LibraryListing>> {
    return this.request('GET', 'artwork');
  }

  /** Loads a saved artwork and its revision from the canvas server. */
  load(id: string): Promise<StorageResult<StoredArtwork>> {
    return this.request('GET', `artwork/${CanvasArtworkStore.id(id)}`);
  }

  /** Saves an artwork through the canvas server, which rejects it if the revision is stale. */
  save(
    document: PixelDocument,
    { expectedRevision }: SaveOptions,
  ): Promise<StorageResult<StoredArtwork>> {
    return this.request('PUT', `artwork/${CanvasArtworkStore.id(document.id)}`, {
      document,
      expectedRevision,
    });
  }

  /** Deletes a saved artwork through the canvas server, if it is still at `revision`. */
  async remove(id: string, revision: string | null): Promise<StorageResult<void>> {
    const query = revision ? `?revision=${encodeURIComponent(revision)}` : '';
    const result = await this.request<unknown>(
      'DELETE',
      `artwork/${CanvasArtworkStore.id(id)}${query}`,
    );
    return result.ok ? { ok: true, value: undefined } : result;
  }

  /** Lists the recoverable drafts the canvas server keeps. */
  listDrafts(): Promise<StorageResult<LibraryListing>> {
    return this.request('GET', 'drafts');
  }

  /** Loads a draft, with the saved revision its edits started from, from the canvas server. */
  loadDraft(id: string): Promise<StorageResult<StoredArtwork>> {
    return this.request('GET', `drafts/${CanvasArtworkStore.id(id)}`);
  }

  /** Saves a draft of unsaved edits through the canvas server. */
  async saveDraft(
    document: PixelDocument,
    baseRevision: string | null,
  ): Promise<StorageResult<void>> {
    const result = await this.request<unknown>(
      'PUT',
      `drafts/${CanvasArtworkStore.id(document.id)}`,
      {
        document,
        baseRevision,
      },
    );
    return result.ok ? { ok: true, value: undefined } : result;
  }

  /** Deletes an artwork's draft through the canvas server. */
  async clearDraft(id: string): Promise<StorageResult<void>> {
    const result = await this.request<unknown>('DELETE', `drafts/${CanvasArtworkStore.id(id)}`);
    return result.ok ? { ok: true, value: undefined } : result;
  }

  /**
   * Tells the canvas server which artwork the panel shows and whether it has unsaved edits.
   *
   * Returns at once; the report is sent in the background, and is resent on every heartbeat while
   * subscribed. Subscribers get an `ownership` event with the server's reply, or a `connection`
   * event if the report fails.
   */
  reportState(state: PanelState): void {
    this.lastState = state;
    void this.sendState();
  }

  // At most one report is in flight, and the next one always carries the latest state,
  // so the server can never apply an older report after a newer one.
  private async sendState(): Promise<void> {
    if (!this.lastState) return;
    if (this.reporting) {
      this.reportAgain = true;
      return;
    }
    this.reporting = true;
    try {
      do {
        this.reportAgain = false;
        const result = await this.request<{ writable: boolean }>('POST', 'panel', this.lastState);
        if (!result.ok)
          this.emit({
            type: 'connection',
            connected: false,
            message: result.error,
            localized: result.localized,
          });
        else this.emit({ type: 'ownership', writable: result.value.writable });
      } while (this.reportAgain);
    } finally {
      this.reporting = false;
    }
  }

  /**
   * Tells the canvas server that the panel has stopped edits after a `pause` event, so another
   * writer can commit the artwork. Request failures are ignored.
   */
  async acknowledgePause(
    requestId: string,
    state: { documentId: string; dirty: boolean },
  ): Promise<void> {
    await this.request<unknown>('POST', 'panel/ack', {
      requestId,
      connection: this.connection,
      ...state,
    });
  }

  /**
   * Adds a listener for changes from the canvas server. The first listener opens the event stream
   * and starts the heartbeat, and removing the last one closes them.
   *
   * @returns A function that removes the listener.
   */
  subscribe(listener: (event: StoreEvent) => void): () => void {
    this.listeners.add(listener);
    if (!this.stream) this.connect();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.disconnect();
    };
  }

  private emit(event: StoreEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private connect(): void {
    const controller = new AbortController();
    this.stream = controller;
    void this.listen(controller.signal);
    this.heartbeat = setInterval(() => void this.sendState(), HEARTBEAT_MS);
  }

  // EventSource cannot send headers, so the stream is read with fetch to keep the bearer
  // token out of the request URL; it reconnects until the store is unsubscribed.
  private async listen(signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      try {
        const response = await this.fetchImpl('/api/events', {
          headers: this.headers(false),
          cache: 'no-store',
          signal,
        });
        if (!response.ok || !response.body)
          throw new Error(`Canvas server responded ${response.status}.`);
        await this.readEvents(response.body, signal);
      } catch {
        // Reported below; aborts end the loop.
      }
      this.connection = null;
      if (signal.aborted) return;
      this.emit({
        type: 'connection',
        connected: false,
        message: DISCONNECTED.message,
        localized: DISCONNECTED,
      });
      await new Promise((resolve) => setTimeout(resolve, RECONNECT_MS));
    }
  }

  private async readEvents(body: ReadableStream<Uint8Array>, signal: AbortSignal): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) return;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        let boundary = buffer.indexOf('\n\n');
        while (boundary >= 0) {
          const block = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const data = block
            .split('\n')
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).replace(/^ /, ''))
            .join('\n');
          if (data) this.receive(data);
          boundary = buffer.indexOf('\n\n');
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  private receive(data: string): void {
    let event: unknown;
    try {
      event = JSON.parse(data);
    } catch {
      return;
    }
    const typed = event as { type?: string; origin?: string; connection?: unknown };
    if (typed.type === 'connected') {
      this.connection = typeof typed.connection === 'string' ? typed.connection : null;
      this.emit({ type: 'connection', connected: true });
      void this.sendState();
      return;
    }
    if (typed.type === 'asset-changed' && typed.origin === this.session.panel) return;
    if (['asset-changed', 'drafts-changed', 'pause', 'resume'].includes(typed.type ?? ''))
      this.emit(event as StoreEvent);
  }

  private disconnect(): void {
    this.stream?.abort();
    this.stream = null;
    this.connection = null;
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }
}
