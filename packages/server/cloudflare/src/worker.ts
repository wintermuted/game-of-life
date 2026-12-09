import { containerEnvironment, type RuntimeEnv } from './config.js';

interface WorkerEnv extends RuntimeEnv {
  LIFE: { getByName(name: string): { fetch(request: Request): Promise<Response> } };
}

export function unavailable(): Response {
  return Response.json(
    { error: 'Game of Life service unavailable.' },
    {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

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
