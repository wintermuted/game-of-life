import { PixelDocument } from '../domain';
import { LibraryListing, StorageResult } from '../storage/localLibrary';
import { ArtworkStore, SaveOptions, StoreEvent, StoredArtwork } from '../storage/store';

export const HEARTBEAT_MS = 5_000;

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
  private source: EventSource | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private lastState: PanelState | null = null;

  constructor(session: CanvasSession, fetchImpl: Fetch = (...args) => fetch(...args)) {
    this.session = session;
    this.fetchImpl = fetchImpl;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<StorageResult<T>> {
    try {
      const response = await this.fetchImpl(`/api/${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.session.token}`,
          'X-Pixel-Panel': this.session.panel,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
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

  private async sendState(): Promise<void> {
    if (!this.lastState) return;
    const result = await this.request<{ writable: boolean }>('POST', 'panel', this.lastState);
    if (!result.ok) this.emit({ type: 'connection', connected: false, message: result.error });
    else this.emit({ type: 'ownership', writable: result.value.writable });
  }

  async acknowledgePause(
    requestId: string,
    state: { documentId: string; dirty: boolean },
  ): Promise<void> {
    await this.request<unknown>('POST', 'panel/ack', { requestId, ...state });
  }

  subscribe(listener: (event: StoreEvent) => void): () => void {
    this.listeners.add(listener);
    if (!this.source) this.connect();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.disconnect();
    };
  }

  private emit(event: StoreEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private connect(): void {
    const query = new URLSearchParams({ panel: this.session.panel, token: this.session.token });
    const source = new EventSource(`/api/events?${query}`);
    this.source = source;
    source.onopen = () => {
      this.emit({ type: 'connection', connected: true });
      void this.sendState();
    };
    source.onerror = () =>
      this.emit({
        type: 'connection',
        connected: false,
        message:
          'Lost connection to the canvas server; agent saves to this artwork are blocked until it reconnects.',
      });
    source.onmessage = (message) => {
      let event: unknown;
      try {
        event = JSON.parse(message.data as string);
      } catch {
        return;
      }
      const typed = event as { type?: string; origin?: string };
      if (typed.type === 'asset-changed' && typed.origin === this.session.panel) return;
      if (['asset-changed', 'drafts-changed', 'pause', 'resume'].includes(typed.type ?? ''))
        this.emit(event as StoreEvent);
    };
    this.heartbeat = setInterval(() => void this.sendState(), HEARTBEAT_MS);
  }

  private disconnect(): void {
    this.source?.close();
    this.source = null;
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }
}
