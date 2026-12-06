import type { ServerResponse } from 'node:http';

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
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'",
  );
  response.writeHead(upstream.status, {
    'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream',
  });
  response.end(Buffer.from(await upstream.arrayBuffer()));
}
