import { readFile, readdir, realpath } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { extname, join, sep } from 'node:path';
import { negotiateLanguage } from './language.js';

/** A packaged UI file held in memory. */
interface Asset {
  /** The file's bytes. */
  content: Buffer;
  /** The file's `Content-Type` header value. */
  type: string;
}

/**
 * Answers a request for a packaged UI path, with a `Content-Security-Policy` for the app.
 *
 * Paths without a file extension get the app shell so client-side routes work: the
 * `index.<language>.html` that best matches the request's `Accept-Language`, or `index.html`
 * when none does. Unknown files and paths with dot segments, backslashes, null bytes or a `.map`
 * extension get `404`, and paths that can't be URL-decoded get `400`.
 */
export type HostedUi = (
  pathname: string,
  response: ServerResponse,
  acceptLanguage?: string,
) => void;

/** The `Content-Type` for each file extension that the packaged UI may serve. */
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

/**
 * Loads the packaged UI into memory and returns a handler that serves it.
 *
 * Only files with a known extension are loaded; hidden files and symbolic links are skipped.
 *
 * @param directory - The packaged UI's build directory, which must contain `index.html`. An
 * `index.<language>.html` beside it is the app shell in that language.
 * @throws `Error` if a file resolves outside `directory`.
 * @throws `Error` if `index.html` is missing.
 */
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
  const shells = new Map<string, Asset>();
  for (const [path, asset] of assets) {
    const language = /^\/index\.([^./]+)\.html$/.exec(path)?.[1];
    if (language) shells.set(language, asset);
  }
  const languages = [...shells.keys()];

  return (pathname, response, acceptLanguage): void => {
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
    let asset = assets.get(path);
    if (!asset && !extname(path)) {
      const language = negotiateLanguage(acceptLanguage, languages);
      asset = (language === undefined ? undefined : shells.get(language)) ?? index;
      response.setHeader('Vary', 'Accept-Language');
    }
    if (!asset) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://jnyeholt.io; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
    );
    response.writeHead(200, { 'Content-Type': asset.type });
    response.end(asset.content);
  };
}
