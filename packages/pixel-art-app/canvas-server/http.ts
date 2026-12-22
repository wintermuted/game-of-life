import type { IncomingMessage, ServerResponse } from 'node:http';
import { toErrorData } from '../src/domain';
import { PixelArtError } from '../src/i18n/PixelArtError';
import { ArtworkCoordinator, PanelState } from './coordinator';
import { CanvasFault, MAX_FILE_BYTES } from './files';

/** Called to pass a request on to the next middleware, optionally with an error. */
type Next = (error?: unknown) => void;
const HEARTBEAT_MS = 10_000;

/** Sends a JSON response that browsers must not cache. */
function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/**
 * Sends an error response as `{ error: { code, message } }`, adding the `key`, `values` and any
 * `problems` the panel translates when the fault has a translatable message. Errors other than
 * {@link CanvasFault} are reported as `'internal_error'` with status 500.
 */
function fail(res: ServerResponse, error: unknown): void {
  const fault =
    error instanceof CanvasFault
      ? error
      : new CanvasFault(
          'internal_error',
          error instanceof Error ? error.message : String(error),
          500,
        );
  send(res, fault.status, {
    error: {
      code: fault.code,
      message: fault.message,
      ...(fault.localized ? toErrorData(fault.localized) : {}),
    },
  });
}

/**
 * Reads a request body as a JSON object.
 *
 * @throws `CanvasFault` `'unsupported_media_type'` (415) if the content type is not JSON,
 * `'too_large'` (413) if the body exceeds twice {@link MAX_FILE_BYTES}, or
 * `'invalid_input'` if the body is not a JSON object.
 */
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

/**
 * Rejects requests that did not come from the canvas page itself.
 *
 * @param req - The request.
 * @param origin - The canvas server origin, such as `http://127.0.0.1:5173`.
 * @throws `CanvasFault` `'forbidden'` (403) if the `Host` header does not match the origin,
 * or the `Origin` or `Sec-Fetch-Site` header shows another origin or site.
 */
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

/**
 * Opens a server-sent event stream that delivers a panel's artwork events, starting with a
 * `connected` event and sending a heartbeat every 10 seconds until either side closes.
 */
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
  const write = (event: unknown) => res.write(`data: ${JSON.stringify(event)}\n\n`);
  const { connection, close: disconnect } = coordinator.connect(panel, write);
  write({ type: 'connected', instanceId: panel.instanceId, connection });
  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  const close = () => {
    clearInterval(heartbeat);
    disconnect();
  };
  req.on('close', close);
  res.on('close', close);
}

/**
 * Creates the Vite middleware that serves the canvas panel API under `/api/`.
 *
 * It answers `/` and `/index.html` with 404 so the browser-store app cannot run on the
 * canvas origin, and passes other non-API paths on. API requests must come from the canvas
 * origin and authenticate with the `X-Pixel-Panel` header and a bearer token.
 *
 * @param coordinator - The coordinator that owns artwork and panels.
 * @param getOrigin - Returns the server origin, or `null` (answered with 503) until the
 * server is listening.
 */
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
        if (!origin) throw new CanvasFault('unavailable', new PixelArtError('canvasStarting'), 503);
        checkRequestOrigin(req, origin);
        const [, , resource, rawId] = url.pathname.split('/');
        const method = req.method ?? 'GET';
        // Every route, including the event stream, authenticates by header so the bearer
        // token never appears in a request URL.
        const authorization = req.headers.authorization ?? '';
        const panel = coordinator.authorize(
          req.headers['x-pixel-panel'],
          authorization.startsWith('Bearer ') ? authorization.slice(7) : '',
        );
        if (resource === 'events' && method === 'GET') {
          openEvents(coordinator, panel, req, res);
          return;
        }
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
