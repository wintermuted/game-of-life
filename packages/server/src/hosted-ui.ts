import { readFile, readdir, realpath } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { extname, join, sep } from 'node:path';

interface Asset {
  content: Buffer;
  type: string;
}

export type HostedUi = (pathname: string, response: ServerResponse) => void;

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

export async function hostedUi(directory: string): Promise<HostedUi> {
  const root = await realpath(directory);
  const assets = new Map<string, Asset>();
  async function collect(folder: string, prefix: string): Promise<void> {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const file = join(folder, entry.name);
      const path = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) await collect(file, path);
      else if (entry.isFile() && types[extname(entry.name)]) {
        const canonical = await realpath(file);
        if (!canonical.startsWith(root + sep))
          throw new Error('Packaged UI asset escaped its directory.');
        assets.set(path, { content: await readFile(canonical), type: types[extname(entry.name)] });
      }
    }
  }
  await collect(root, '');
  const index = assets.get('/index.html');
  if (!index) throw new Error('Packaged UI entry point missing.');

  return (pathname, response): void => {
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
    const asset = assets.get(path) ?? (extname(path) ? undefined : index);
    if (!asset) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
    );
    response.writeHead(200, { 'Content-Type': asset.type });
    response.end(asset.content);
  };
}
