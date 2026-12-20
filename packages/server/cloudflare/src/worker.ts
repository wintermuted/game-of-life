import { containerEnvironment, type RuntimeEnv } from './config.js';

/** The bindings of the Worker. */
interface WorkerEnv extends RuntimeEnv {
  /** The namespace of the Durable Object that runs the app container. */
  LIFE: { getByName(name: string): { fetch(request: Request): Promise<Response> } };
}

/** Returns an uncached `503` JSON response saying the service is unavailable. */
export function unavailable(): Response {
  return Response.json(
    { error: 'Game of Life service unavailable.' },
    {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

/**
 * Handles a public request by forwarding it to the single `life` container Durable Object.
 *
 * Requests for another origin or `/health` get `404`. Responses are marked `no-store` and get an
 * HSTS header.
 *
 * @returns The container's response, or a `503` response if the configuration is invalid or
 * routing fails.
 */
export async function workerFetch(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const values = containerEnvironment(env);
    const url = new URL(request.url);
    if (url.origin !== values.GAME_OF_LIFE_ORIGIN || url.pathname === '/health')
      return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    const result = await env.LIFE.getByName('life').fetch(request);
    const response = new Response(result.body, result);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Strict-Transport-Security', 'max-age=31536000');
    return response;
  } catch {
    console.error('Game of Life Worker configuration or routing failure.');
    return unavailable();
  }
}
