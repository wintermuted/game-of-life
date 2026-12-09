import { readFile, realpath, stat } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function missing(error: unknown): boolean {
  return (
    error instanceof Error && 'code' in error && ['ENOENT', 'ENOTDIR'].includes(String(error.code))
  );
}

export async function serveHostedUi(
  directory: string,
  pathname: string,
  response: ServerResponse,
): Promise<void> {
  const root = await realpath(directory);
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (
    !path.startsWith('/') ||
    path.includes('\\') ||
    path.includes('\0') ||
    path.split('/').some((part) => part.startsWith('.')) ||
    path.endsWith('.map')
  ) {
    response.writeHead(404).end();
    return;
  }
  let file = resolve(root, '.' + path);
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(404).end();
    return;
  }
  try {
    if (!(await stat(file)).isFile()) file = resolve(root, 'index.html');
  } catch (error) {
    if (!missing(error)) throw error;
    if (extname(path)) {
      response.writeHead(404).end();
      return;
    }
    file = resolve(root, 'index.html');
  }
  const canonical = await realpath(file);
  if (!canonical.startsWith(root + sep) || !types[extname(canonical)]) {
    response.writeHead(404).end();
    return;
  }
  const content = await readFile(canonical);
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  );
  response.writeHead(200, { 'Content-Type': types[extname(canonical)] });
  response.end(content);
}
