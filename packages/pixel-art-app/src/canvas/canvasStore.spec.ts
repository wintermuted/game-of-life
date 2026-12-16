import { CanvasArtworkStore, readCanvasSession } from './canvasStore';
import { StoreEvent } from '../storage/store';

const session = { panel: 'pixel-1', token: 'secret-token', documentId: null };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

// An event-stream response the test pushes SSE frames into.
function eventStream(): { response: Response; push: (event: unknown) => void } {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) });
  const encoder = new TextEncoder();
  return {
    response: new Response(body, { status: 200 }),
    push: (event) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)),
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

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

  test('streams events with header auth, keeps the token out of URLs, and acks per connection', async () => {
    const stream = eventStream();
    const fetchImpl = vi.fn(async (url: string) =>
      url === '/api/events' ? stream.response : jsonResponse(200, { writable: true }),
    );
    const store = new CanvasArtworkStore(session, fetchImpl as unknown as typeof fetch);
    const events: StoreEvent[] = [];
    const unsubscribe = store.subscribe((event) => events.push(event));
    await tick();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/events');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer secret-token',
      'X-Pixel-Panel': 'pixel-1',
    });

    stream.push({ type: 'connected', instanceId: 'pixel-1', connection: 'conn-1' });
    stream.push({ type: 'asset-changed', id: 'a', revision: 'r', origin: 'pixel-1' });
    stream.push({ type: 'asset-changed', id: 'a', revision: 'r', origin: 'agent' });
    stream.push({ type: 'pause', requestId: 'q', id: 'a', connection: 'conn-1' });
    await tick();
    expect(events.map((event) => event.type)).toStrictEqual([
      'connection',
      'asset-changed',
      'pause',
    ]);

    await store.acknowledgePause('q', { documentId: 'a', dirty: false });
    const calls = fetchImpl.mock.calls as unknown as [string, RequestInit][];
    const [ackUrl, ackInit] = calls[calls.length - 1];
    expect(ackUrl).toBe('/api/panel/ack');
    expect(JSON.parse(ackInit.body as string)).toStrictEqual({
      requestId: 'q',
      connection: 'conn-1',
      documentId: 'a',
      dirty: false,
    });
    expect(calls.every(([path]) => !path.includes('secret-token'))).toBe(true);

    unsubscribe();
    expect((init.signal as AbortSignal).aborted).toBe(true);
  });

  test('sends one state report at a time and always follows up with the latest state', async () => {
    const pending: ((response: Response) => void)[] = [];
    const fetchImpl = vi.fn(() => new Promise<Response>((resolve) => pending.push(resolve)));
    const store = new CanvasArtworkStore(session, fetchImpl as unknown as typeof fetch);
    store.reportState({ documentId: 'a', dirty: true, revision: null });
    store.reportState({ documentId: 'a', dirty: false, revision: null });
    store.reportState({ documentId: 'b', dirty: false, revision: null });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    pending[0](jsonResponse(200, { writable: true }));
    await tick();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const bodies = (fetchImpl.mock.calls as unknown as [string, RequestInit][]).map(([, init]) =>
      JSON.parse(init.body as string),
    );
    expect(bodies).toStrictEqual([
      { documentId: 'a', dirty: true, revision: null },
      { documentId: 'b', dirty: false, revision: null },
    ]);
    pending[1](jsonResponse(200, { writable: true }));
    await tick();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
