// @vitest-environment node
import { createServer, request, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPixelDocument } from '../src/domain';
import { ArtworkCoordinator, PanelState } from './coordinator';
import { ArtworkFiles, MAX_FILE_BYTES } from './files';
import { createCanvasMiddleware } from './http';

const ID = 'artwork-aaaa0001';
let root: string;
let server: Server;
let origin: string;
let coordinator: ArtworkCoordinator;
let panel: PanelState;
let starting: boolean;

interface Reply {
  status: number;
  body: string;
}

function call(
  method: string,
  path: string,
  { headers = {}, body }: { headers?: Record<string, string>; body?: string } = {},
): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = request(`${origin}${path}`, { method, headers }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: text }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

function auth(extra: Record<string, string> = {}): Record<string, string> {
  return { authorization: `Bearer ${panel.token}`, 'x-pixel-panel': panel.instanceId, ...extra };
}

const json = { 'content-type': 'application/json' };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'pixel-http-'));
  coordinator = new ArtworkCoordinator(new ArtworkFiles(root));
  starting = false;
  const middleware = createCanvasMiddleware(coordinator, () => (starting ? '' : origin));
  server = createServer((req, res) =>
    middleware(req, res, () => {
      res.statusCode = 200;
      res.end('static');
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  panel = coordinator.openPanel('panel-a');
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await rm(root, { recursive: true, force: true });
});

describe('canvas HTTP API', () => {
  test('never serves the browser-store app on the canvas origin', async () => {
    expect((await call('GET', '/')).status).toBe(404);
    expect((await call('GET', '/index.html')).status).toBe(404);
    expect((await call('GET', '/canvas.html')).body).toBe('static');
  });

  test('requires the panel token, panel id, expected Host and same origin', async () => {
    expect((await call('GET', '/api/artwork')).status).toBe(401);
    expect(
      (await call('GET', '/api/artwork', { headers: auth({ authorization: 'Bearer nope' }) }))
        .status,
    ).toBe(401);
    expect(
      (await call('GET', '/api/artwork', { headers: auth({ 'x-pixel-panel': 'panel-b' }) })).status,
    ).toBe(401);
    expect(
      (await call('GET', '/api/artwork', { headers: auth({ host: 'evil.test' }) })).status,
    ).toBe(403);
    expect(
      (await call('GET', '/api/artwork', { headers: auth({ origin: 'http://evil.test' }) })).status,
    ).toBe(403);
    expect(
      (await call('GET', '/api/artwork', { headers: auth({ 'sec-fetch-site': 'cross-site' }) }))
        .status,
    ).toBe(403);
    expect((await call('GET', '/api/artwork', { headers: auth({ origin }) })).status).toBe(200);
    coordinator.closePanel('panel-a');
    expect((await call('GET', '/api/artwork', { headers: auth() })).status).toBe(401);
  });

  test('accepts only bounded JSON bodies', async () => {
    const document = createPixelDocument({ id: ID, name: 'A', width: 1, height: 1 });
    const put = (headers: Record<string, string>, body: string) =>
      call('PUT', `/api/artwork/${ID}`, { headers: auth(headers), body });
    expect((await put({ 'content-type': 'text/plain' }, '{}')).status).toBe(415);
    expect((await put(json, '{not json')).status).toBe(400);
    expect((await put(json, 'x'.repeat(MAX_FILE_BYTES * 2 + 1))).status).toBe(413);
    const mismatched = {
      document: { ...document, id: 'artwork-bbbb0002' },
      expectedRevision: null,
    };
    expect((await put(json, JSON.stringify(mismatched))).status).toBe(400);
    const created = await put(json, JSON.stringify({ document, expectedRevision: null }));
    expect(created.status).toBe(200);
    const again = await put(json, JSON.stringify({ document, expectedRevision: null }));
    expect(again.status).toBe(409);
    expect(JSON.parse(again.body)).toStrictEqual({
      error: {
        code: 'conflict',
        message: `Artwork ${ID} already exists; not overwriting it.`,
        key: 'alreadyExists',
        values: { id: ID },
      },
    });
    const read = await call('GET', `/api/artwork/${ID}`, { headers: auth() });
    expect(JSON.parse(read.body).document).toStrictEqual(document);
  });

  test('reports each problem of an invalid document as a code with values', async () => {
    const document = { ...createPixelDocument({ id: ID, name: 'A', width: 1, height: 1 }), x: 1 };
    const reply = await call('PUT', `/api/artwork/${ID}`, {
      headers: auth(json),
      body: JSON.stringify({ document, expectedRevision: null }),
    });
    expect(reply.status).toBe(400);
    expect(JSON.parse(reply.body)).toStrictEqual({
      error: {
        code: 'invalid_artwork',
        message: 'Invalid pixel document: unknown field "x"',
        key: 'invalidDocument',
        values: {},
        problems: [{ key: 'docUnknownField', values: { field: 'x' } }],
      },
    });
  });

  test('sends agent-only faults without a translatable message', async () => {
    const unknown = await call('GET', '/api/nowhere', { headers: auth() });
    expect(JSON.parse(unknown.body)).toStrictEqual({
      error: { code: 'not_found', message: 'Unknown canvas API route.' },
    });
    starting = true;
    const early = await call('GET', '/api/artwork', { headers: auth() });
    expect(early.status).toBe(503);
    expect(JSON.parse(early.body).error).toMatchObject({
      code: 'unavailable',
      key: 'canvasStarting',
    });
  });

  test('streams events only to authorized panels and targets pauses to the owner', async () => {
    expect((await call('GET', `/api/events?panel=panel-a&token=${panel.token}`)).status).toBe(401);
    expect(
      (await call('GET', '/api/events', { headers: auth({ authorization: 'Bearer wrong' }) }))
        .status,
    ).toBe(401);
    const received: string[] = [];
    const stream = await new Promise<import('node:http').IncomingMessage>((resolve) => {
      request(`${origin}/api/events`, { headers: auth() }, (res) => resolve(res)).end();
    });
    stream.setEncoding('utf8');
    stream.on('data', (chunk: string) => received.push(chunk));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(panel.connections).toBe(1);
    const report = await call('POST', '/api/panel', {
      headers: auth(json),
      body: JSON.stringify({ documentId: ID, dirty: false, revision: null }),
    });
    expect(JSON.parse(report.body)).toStrictEqual({ writable: true });

    const document = createPixelDocument({ id: ID, name: 'Agent', width: 1, height: 1 });
    const saving = coordinator.save(document, null, { kind: 'agent' });
    while (!received.join('').includes('"type":"pause"'))
      await new Promise((resolve) => setTimeout(resolve, 5));
    const requestId = /"requestId":"([^"]+)"/.exec(received.join(''))?.[1];
    const connection = /"type":"connected"[^}]*"connection":"([^"]+)"/.exec(received.join(''))?.[1];
    const ack = (body: Record<string, unknown>) =>
      call('POST', '/api/panel/ack', { headers: auth(json), body: JSON.stringify(body) });
    expect((await ack({ requestId, dirty: false, documentId: ID })).status).toBe(400);
    expect((await ack({ requestId, connection, dirty: false, documentId: ID })).status).toBe(200);
    expect((await ack({ requestId, connection, dirty: false, documentId: ID })).status).toBe(400);
    expect((await saving).document).toStrictEqual(document);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const events = received.join('');
    expect(events.indexOf('"type":"asset-changed"')).toBeLessThan(
      events.indexOf('"type":"resume"'),
    );

    stream.destroy();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(panel.connections).toBe(0);
    expect(events).toContain('"type":"connected"');
  });
});
