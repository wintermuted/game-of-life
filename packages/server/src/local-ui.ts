import type { ServerResponse } from 'node:http';

/**
 * Returns the origin of the local UI dev server to proxy to, from `LOCAL_UI_ORIGIN`.
 *
 * @returns The origin, or `undefined` when `LOCAL_UI_ORIGIN` is not set.
 * @throws `Error` if the origin is set outside the local identity harness, or is not an
 * `http://127.0.0.1` or `http://host.docker.internal` origin with a port.
 */
export function localUiOrigin(): string | undefined {
  const value = process.env.LOCAL_UI_ORIGIN;
  if (!value) return undefined;
  const url = new URL(value);
  if (
    process.env.LOCAL_IDENTITY_TEST !== '1' ||
    url.protocol !== 'http:' ||
    !['127.0.0.1', 'host.docker.internal'].includes(url.hostname) ||
    url.origin !== value ||
    !url.port
  ) {
    throw new Error('UI proxy is restricted to the explicit local development harness.');
  }
  return value;
}

/**
 * Fetches a path from the local UI dev server and sends it as the response, with the upstream
 * status and content type.
 *
 * No request headers, cookies or credentials are forwarded, redirects are refused and the fetch
 * times out after 8 seconds.
 *
 * @param origin - The dev server's origin, from {@link localUiOrigin}.
 * @param path - The path and query to fetch.
 * @param response - The response to send.
 */
export async function proxyLocalUi(
  origin: string,
  path: string,
  response: ServerResponse,
): Promise<void> {
  // Never forward app cookies, authorization or browser-supplied upstream hosts.
  const upstream = await fetch(origin + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  response.removeHeader('Content-Security-Policy');
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://jnyeholt.io; base-uri 'self'; frame-ancestors 'none'",
  );
  response.writeHead(upstream.status, {
    'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream',
  });
  response.end(Buffer.from(await upstream.arrayBuffer()));
}
