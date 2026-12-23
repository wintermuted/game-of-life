import { CanvasArtworkStore, readCanvasSession } from './canvasStore';
import { createPixelDocument } from '../domain';
import i18n from '../i18n/config';
import { errorText, failureText } from '../i18n/errorText';
import { PixelArtError } from '../i18n/PixelArtError';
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
    expect(result).toMatchObject({ ok: false, code: 'conflict', error: 'Changed.' });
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

describe('CanvasArtworkStore errors', () => {
  const en = i18n.getFixedT('en');
  const es = i18n.getFixedT('es');

  // Returns what a request that the server answers with `status` and `body` shows the reader.
  async function failure(status: number, body: unknown): Promise<{ en: string; es: string }> {
    const fetchImpl = vi.fn(async () =>
      body === undefined ? new Response('', { status }) : jsonResponse(status, body),
    );
    const store = new CanvasArtworkStore(session, fetchImpl as unknown as typeof fetch);
    const result = await store.load('artwork-aaaa0001');
    if (result.ok) throw new Error('Expected the request to fail.');
    return { en: failureText(en, result), es: failureText(es, result) };
  }

  test('shows the message the server names, translated, instead of its English text', async () => {
    const body = {
      error: {
        code: 'not_found',
        message: 'No artwork with id artwork-aaaa0001.',
        key: 'artworkNotFound',
        values: { id: 'artwork-aaaa0001' },
      },
    };
    expect(await failure(404, body)).toStrictEqual({
      en: 'No artwork with id artwork-aaaa0001.',
      es: 'No hay ninguna obra con el id artwork-aaaa0001.',
    });
  });

  test('lists each problem of an invalid document the server rejected', async () => {
    const body = {
      error: {
        code: 'invalid_artwork',
        message: 'Invalid pixel document: unknown field "extra"; name must be 1–80 characters',
        key: 'invalidDocument',
        values: {},
        problems: [
          { key: 'docUnknownField', values: { field: 'extra' } },
          { key: 'docNameLength', values: { field: 'name', min: 1, max: 80 } },
        ],
      },
    };
    expect((await failure(400, body)).es).toBe(
      'Documento de pixel art no válido: campo desconocido "extra" y name debe tener entre 1 y 80 caracteres',
    );
  });

  test('falls back to the code, then the status, for errors the editor does not know', async () => {
    const unknown = { error: { code: 'unsafe_path', message: 'Artwork x is not a regular file.' } };
    expect(await failure(400, unknown)).toStrictEqual({
      en: 'The canvas server could not complete the request (unsafe_path).',
      es: 'El servidor del lienzo no pudo completar la solicitud (unsafe_path).',
    });
    const badKey = { error: { code: 'conflict', key: 'docRowCount', values: {}, message: 'x' } };
    expect((await failure(409, badKey)).en).toBe(
      'The canvas server could not complete the request (conflict).',
    );
    expect((await failure(502, undefined)).es).toBe('El servidor del lienzo respondió 502.');
    expect((await failure(500, { error: { code: '<b>', message: 'x' } })).en).toBe(
      'Canvas server responded 500.',
    );
  });

  test('keeps a save warning as a translatable error and drops its English text', async () => {
    const document = createPixelDocument({ id: 'artwork-aaaa0001', name: 'Cat' });
    const reply = (warning: unknown) =>
      vi.fn(async () => jsonResponse(200, { document, revision: 'r', warning }));
    const save = async (warning: unknown) => {
      const fetchImpl = reply(warning) as unknown as typeof fetch;
      const result = await new CanvasArtworkStore(session, fetchImpl).save(document, {
        expectedRevision: null,
      });
      if (!result.ok) throw new Error('Expected the save to succeed.');
      return result.value;
    };
    const named = await save({
      key: 'draftNotRemoved',
      values: {},
      message: 'Saved, but its recovery draft could not be removed: EBUSY',
    });
    expect(named.warning).toBeInstanceOf(PixelArtError);
    expect(errorText(en, named.warning)).toBe(
      'Saved, but its recovery draft could not be removed.',
    );
    expect(errorText(es, named.warning)).toBe(
      'Se guardó, pero no se pudo eliminar su borrador de recuperación.',
    );
    const unknown = await save('Saved, but its recovery draft could not be removed: EBUSY');
    expect(errorText(es, unknown.warning)).toBe(
      'Se guardó, pero no se pudo eliminar su borrador de recuperación.',
    );
    expect(await save(undefined)).toStrictEqual({ document, revision: 'r' });
  });
});
