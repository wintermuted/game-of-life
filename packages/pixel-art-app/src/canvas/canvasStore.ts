import { PixelDocument } from '../domain';
import { LibraryListing, StorageResult } from '../storage/localLibrary';
import { ArtworkStore, SaveOptions, StoreEvent, StoredArtwork } from '../storage/store';

export const HEARTBEAT_MS = 5_000;
export const RECONNECT_MS = 2_000;

const DISCONNECTED_MESSAGE =
  'Lost connection to the canvas server; agent saves to this artwork are blocked until it reconnects.';

export interface CanvasSession {
  panel: string;
  token: string;
  documentId: string | null;
}

// Reads the per-panel credentials from the URL the extension returned. The token is in
// the fragment so it never reaches server logs or Referer headers.
export function readCanvasSession(location: Location): CanvasSession | null {
  const query = new URLSearchParams(location.search);
  const token = new URLSearchParams(location.hash.slice(1)).get('token');
  const panel = query.get('panel');
  if (!panel || !token) return null;
  return { panel, token, documentId: query.get('document') };
}

type Fetch = typeof fetch;
interface PanelState {
  documentId: string;
  dirty: boolean;
  revision: string | null;
}

export class CanvasArtworkStore implements ArtworkStore {
  readonly kind = 'canvas' as const;
  readonly label = 'This worktree (pixel-art/)';
  private readonly session: CanvasSession;
  private readonly fetchImpl: Fetch;
  private readonly listeners = new Set<(event: StoreEvent) => void>();
  private stream: AbortController | null = null;
  private connection: string | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private lastState: PanelState | null = null;
  private reporting = false;
  private reportAgain = false;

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
        return {
          ok: false,
          code: error?.code,
          error: error?.message ?? `Canvas server responded ${response.status}.`,
        };
      }
      return { ok: true, value: payload as T };
    } catch (cause) {
      return {
        ok: false,
        code: 'offline',
        error: `The canvas server is unreachable (${cause instanceof Error ? cause.message : String(cause)}).`,
      };
    }
  }

  private static id(id: string): string {
    return encodeURIComponent(id);
  }

  list(): Promise<StorageResult<LibraryListing>> {
    return this.request('GET', 'artwork');
  }

  load(id: string): Promise<StorageResult<StoredArtwork>> {
    return this.request('GET', `artwork/${CanvasArtworkStore.id(id)}`);
  }

  save(
    document: PixelDocument,
    { expectedRevision }: SaveOptions,
  ): Promise<StorageResult<StoredArtwork>> {
    return this.request('PUT', `artwork/${CanvasArtworkStore.id(document.id)}`, {
      document,
      expectedRevision,
    });
  }

  async remove(id: string, revision: string | null): Promise<StorageResult<void>> {
    const query = revision ? `?revision=${encodeURIComponent(revision)}` : '';
    const result = await this.request<unknown>(
      'DELETE',
      `artwork/${CanvasArtworkStore.id(id)}${query}`,
    );
    return result.ok ? { ok: true, value: undefined } : result;
  }

  listDrafts(): Promise<StorageResult<LibraryListing>> {
    return this.request('GET', 'drafts');
  }

  loadDraft(id: string): Promise<StorageResult<StoredArtwork>> {
    return this.request('GET', `drafts/${CanvasArtworkStore.id(id)}`);
  }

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

  async clearDraft(id: string): Promise<StorageResult<void>> {
    const result = await this.request<unknown>('DELETE', `drafts/${CanvasArtworkStore.id(id)}`);
    return result.ok ? { ok: true, value: undefined } : result;
  }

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
        if (!result.ok) this.emit({ type: 'connection', connected: false, message: result.error });
        else this.emit({ type: 'ownership', writable: result.value.writable });
      } while (this.reportAgain);
    } finally {
      this.reporting = false;
    }
  }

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
      this.emit({ type: 'connection', connected: false, message: DISCONNECTED_MESSAGE });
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
