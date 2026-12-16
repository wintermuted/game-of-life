import type { IncomingMessage, ServerResponse } from 'node:http';
import { ArtworkCoordinator, PanelState } from './coordinator';
import { CanvasFault, MAX_FILE_BYTES } from './files';

type Next = (error?: unknown) => void;
const HEARTBEAT_MS = 10_000;

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function fail(res: ServerResponse, error: unknown): void {
  const fault =
    error instanceof CanvasFault
      ? error
      : new CanvasFault(
          'internal_error',
          error instanceof Error ? error.message : String(error),
          500,
        );
  send(res, fault.status, { error: { code: fault.code, message: fault.message } });
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? ''))
    throw new CanvasFault(
      'unsupported_media_type',
      'Send JSON with Content-Type application/json.',
      415,
    );
  const limit = MAX_FILE_BYTES * 2;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new CanvasFault('too_large', 'Request body is too large.', 413);
    chunks.push(chunk as Buffer);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new CanvasFault('invalid_input', 'Request body is not valid JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
    throw new CanvasFault('invalid_input', 'Request body must be a JSON object.');
  return parsed as Record<string, unknown>;
}

function checkRequestOrigin(req: IncomingMessage, origin: string): void {
  const expectedHost = new URL(origin).host;
  if (req.headers.host !== expectedHost)
    throw new CanvasFault('forbidden', 'Unexpected Host header.', 403);
  const requestOrigin = req.headers.origin;
  if (requestOrigin !== undefined && requestOrigin !== origin)
    throw new CanvasFault('forbidden', 'Cross-origin requests are not allowed.', 403);
  const site = req.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin' && site !== 'none')
    throw new CanvasFault('forbidden', 'Cross-site requests are not allowed.', 403);
}

function openEvents(
  coordinator: ArtworkCoordinator,
  panel: PanelState,
  req: IncomingMessage,
  res: ServerResponse,
): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
  });
  panel.connections += 1;
  const write = (event: unknown) => res.write(`data: ${JSON.stringify(event)}\n\n`);
  write({ type: 'connected', instanceId: panel.instanceId });
  const unsubscribe = coordinator.subscribe(write, panel.instanceId);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    unsubscribe();
    panel.connections = Math.max(0, panel.connections - 1);
  };
  req.on('close', close);
  res.on('close', close);
}

export function createCanvasMiddleware(
  coordinator: ArtworkCoordinator,
  getOrigin: () => string | null,
): (req: IncomingMessage, res: ServerResponse, next: Next) => void {
  return (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://canvas.invalid');
    // The browser-store app must not run on the canvas origin.
    if (url.pathname === '/' || url.pathname === '/index.html') {
      send(res, 404, { error: { code: 'not_found', message: 'Open the canvas URL instead.' } });
      return;
    }
    if (!url.pathname.startsWith('/api/')) {
      next();
      return;
    }
    void (async () => {
      try {
        const origin = getOrigin();
        if (!origin) throw new CanvasFault('unavailable', 'Canvas server is starting.', 503);
        checkRequestOrigin(req, origin);
        const [, , resource, rawId] = url.pathname.split('/');
        const method = req.method ?? 'GET';
        if (resource === 'events' && method === 'GET') {
          const panel = coordinator.authorize(
            url.searchParams.get('panel'),
            url.searchParams.get('token'),
          );
          openEvents(coordinator, panel, req, res);
          return;
        }
        const authorization = req.headers.authorization ?? '';
        const panel = coordinator.authorize(
          req.headers['x-pixel-panel'],
          authorization.startsWith('Bearer ') ? authorization.slice(7) : '',
        );
        const id = rawId === undefined ? undefined : decodeURIComponent(rawId);
        if (resource === 'panel' && method === 'POST' && id === undefined) {
          send(res, 200, coordinator.reportPanel(panel, await readJson(req)));
        } else if (resource === 'panel' && method === 'POST' && id === 'ack') {
          coordinator.acknowledgePause(panel, await readJson(req));
          send(res, 200, { ok: true });
        } else if (resource === 'session' && method === 'GET') {
          send(res, 200, { instanceId: panel.instanceId, documentId: panel.documentId });
        } else if (resource === 'artwork' && id === undefined && method === 'GET') {
          send(res, 200, await coordinator.list());
        } else if (resource === 'artwork' && id && method === 'GET') {
          send(res, 200, await coordinator.read(id));
        } else if (resource === 'artwork' && id && method === 'PUT') {
          const body = await readJson(req);
          if ((body.document as { id?: unknown } | undefined)?.id !== id)
            throw new CanvasFault('invalid_input', 'Document id must match the URL.');
          send(
            res,
            200,
            await coordinator.save(body.document, body.expectedRevision ?? null, {
              kind: 'panel',
              panel,
            }),
          );
        } else if (resource === 'artwork' && id && method === 'DELETE') {
          await coordinator.remove(id, url.searchParams.get('revision'), panel);
          send(res, 200, { ok: true });
        } else if (resource === 'drafts' && id === undefined && method === 'GET') {
          send(res, 200, await coordinator.listDrafts());
        } else if (resource === 'drafts' && id && method === 'GET') {
          send(res, 200, await coordinator.readDraft(id));
        } else if (resource === 'drafts' && id && method === 'PUT') {
          const body = await readJson(req);
          if ((body.document as { id?: unknown } | undefined)?.id !== id)
            throw new CanvasFault('invalid_input', 'Document id must match the URL.');
          await coordinator.saveDraft(panel, body.document, body.baseRevision ?? null);
          send(res, 200, { ok: true });
        } else if (resource === 'drafts' && id && method === 'DELETE') {
          await coordinator.clearDraft(panel, id);
          send(res, 200, { ok: true });
        } else {
          throw new CanvasFault('not_found', 'Unknown canvas API route.', 404);
        }
      } catch (error) {
        if (!res.headersSent) fail(res, error);
        else res.end();
      }
    })();
  };
}
