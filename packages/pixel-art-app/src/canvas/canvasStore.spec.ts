import { CanvasArtworkStore, readCanvasSession } from './canvasStore';
import { StoreEvent } from '../storage/store';

class FakeEventSource {
  static last: FakeEventSource | null = null;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  closed = false;
  constructor(readonly url: string) {
    FakeEventSource.last = this;
  }
  close(): void {
    this.closed = true;
  }
}

const session = { panel: 'pixel-1', token: 'secret-token', documentId: null };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CanvasArtworkStore', () => {
  test('reads panel credentials from the query and fragment', () => {
    const location = new URL(
      'http://127.0.0.1:1/canvas.html?panel=pixel-1&document=artwork-aaaa0001#token=abc',
    );
    expect(readCanvasSession(location as unknown as Location)).toStrictEqual({
      panel: 'pixel-1',
      token: 'abc',
      documentId: 'artwork-aaaa0001',
    });
    expect(
      readCanvasSession(new URL('http://127.0.0.1:1/canvas.html') as unknown as Location),
    ).toBeNull();
  });

  test('authenticates every request and surfaces server error codes', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(409, { error: { code: 'conflict', message: 'Changed.' } }),
    );
    const store = new CanvasArtworkStore(session, fetchImpl as unknown as typeof fetch);
    const result = await store.load('artwork-aaaa0001');
    expect(result).toStrictEqual({ ok: false, code: 'conflict', error: 'Changed.' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/artwork/artwork-aaaa0001');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer secret-token',
      'X-Pixel-Panel': 'pixel-1',
    });
  });

  test('forwards other writers’ changes and pauses but ignores its own writes', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { writable: true }));
    const store = new CanvasArtworkStore(session, fetchImpl as unknown as typeof fetch);
    const events: StoreEvent[] = [];
    const unsubscribe = store.subscribe((event) => events.push(event));
    const source = FakeEventSource.last as FakeEventSource;
    expect(source.url).toBe('/api/events?panel=pixel-1&token=secret-token');
    const deliver = (event: unknown) => source.onmessage?.({ data: JSON.stringify(event) });
    deliver({ type: 'asset-changed', id: 'a', revision: 'r', origin: 'pixel-1' });
    deliver({ type: 'asset-changed', id: 'a', revision: 'r', origin: 'agent' });
    deliver({ type: 'pause', requestId: 'q', id: 'a' });
    expect(events.map((event) => event.type)).toStrictEqual(['asset-changed', 'pause']);

    await store.acknowledgePause('q', { documentId: 'a', dirty: false });
    const calls = fetchImpl.mock.calls;
    const [url, init] = calls[calls.length - 1] as unknown as [string, RequestInit];
    expect(url).toBe('/api/panel/ack');
    expect(JSON.parse(init.body as string)).toStrictEqual({
      requestId: 'q',
      documentId: 'a',
      dirty: false,
    });

    unsubscribe();
    expect(source.closed).toBe(true);
  });
});
