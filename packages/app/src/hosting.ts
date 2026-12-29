// Where the built app is hosted. The address comes only from the deploy settings, so the same
// code builds for a domain root, a path such as /game-of-life/ or a PR preview:
//
// - SITE_URL is the address the site is published at, such as https://example.org/. Absolute URLs
//   such as og:url come from it. Builds without it, such as local and test builds, have no og:url.
// - VITE_BASE_URL is the path the build is served under, such as /previews/pr-12/. Without it,
//   the build uses SITE_URL's path, and without either, the domain root.
// - MOVED_TO and MOVED_UNTIL are set only for the old GitHub Pages address's last build, which
//   shows a notice that the app has moved to MOVED_TO and that the old address stops serving it
//   on MOVED_UNTIL.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';

/** The settings that say where a build is hosted, as the deploy workflow sets them. */
export interface HostingSettings {
  /** The address the site is published at. Unset in local and test builds. */
  SITE_URL?: string;
  /** The path the build is served under. Defaults to `SITE_URL`'s path, then `/`. */
  VITE_BASE_URL?: string;
  /** The app's new address, for the old address's last build only. Needs `MOVED_UNTIL`. */
  MOVED_TO?: string;
  /** The last day the old address serves the app, as `YYYY-MM-DD`. Needs `MOVED_TO`. */
  MOVED_UNTIL?: string;
}

/** The notice that the app has moved, which the old address's last build shows. */
export interface MovedNotice {
  /** The app's new address, ending in a slash. */
  to: string;
  /** The last day the old address serves the app, as `YYYY-MM-DD`. */
  until: string;
}

/** The token in index.html that stands for the site's address, ending in a slash. */
export const SITE_URL_TOKEN = '%SITE_URL%';

/**
 * The copies of index.html that a build publishes, so a host serves `/play` with HTTP 200 and the
 * page's link-preview tags. GitHub Pages serves `play.html` at `/play`. A host that doesn't resolve
 * extensionless URLs serves `play/index.html`, after redirecting `/play` to `/play/` if it needs to.
 */
export const PAGE_COPIES = ['play.html', 'play/index.html'] as const;

/**
 * Returns the site's address from a `SITE_URL` setting, ending in a slash, or `undefined` when it
 * isn't set.
 * @param value - The setting's value.
 * @param setting - The setting's name, for the error message. Defaults to `SITE_URL`.
 * @throws `Error` if the value isn't an https URL without credentials, a query or a fragment, so a
 * mistyped setting fails the build instead of publishing a wrong address.
 */
export function readSiteUrl(value: string | undefined, setting = 'SITE_URL'): string | undefined {
  if (!value) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${setting} must be an absolute https URL, not ${value}`);
  }
  if (url.protocol !== 'https:') throw new Error(`${setting} must use https, not ${value}`);
  if (url.username || url.password || /[?#]/.test(value))
    throw new Error(`${setting} can't have credentials, a query or a fragment: ${value}`);
  return url.href.endsWith('/') ? url.href : `${url.href}/`;
}

/**
 * Returns the moved notice from the `MOVED_TO` and `MOVED_UNTIL` settings, or `undefined` when
 * neither is set.
 * @throws `Error` if only one is set, `MOVED_TO` isn't an https URL, or `MOVED_UNTIL` isn't a real
 * `YYYY-MM-DD` date, so the old address never shows a notice without a working link or a date.
 */
export function readMovedNotice(settings: HostingSettings): MovedNotice | undefined {
  const to = readSiteUrl(settings.MOVED_TO, 'MOVED_TO');
  const until = settings.MOVED_UNTIL;
  if (!to && !until) return undefined;
  if (!to || !until) throw new Error('MOVED_TO and MOVED_UNTIL must be set together');
  const day = Date.parse(`${until}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(until) ||
    Number.isNaN(day) ||
    !new Date(day).toISOString().startsWith(until)
  )
    throw new Error(`MOVED_UNTIL must be a real day such as 2027-03-28, not ${until}`);
  return { to, until };
}

/**
 * Returns the path the build is served under, starting and ending with a slash: `/` at a domain
 * root, or a path such as `/game-of-life/`.
 * @throws `Error` if `VITE_BASE_URL` isn't a path that starts with a slash, or `SITE_URL` is
 * invalid.
 */
export function readBasePath(settings: HostingSettings): string {
  const base = settings.VITE_BASE_URL;
  if (base) {
    if (!/^\/[^?#\\]*$/.test(base) || base.includes('//'))
      throw new Error(`VITE_BASE_URL must be a path that starts with /, not ${base}`);
    return base.endsWith('/') ? base : `${base}/`;
  }
  const site = readSiteUrl(settings.SITE_URL);
  return site ? new URL(site).pathname : '/';
}

/**
 * Returns index.html with the site's address in place of {@link SITE_URL_TOKEN}, or without the
 * tags that hold the token when there's no address.
 */
export function renderSiteUrl(html: string, site: string | undefined): string {
  if (site) return html.replaceAll(SITE_URL_TOKEN, site);
  return html.replace(new RegExp(`[ \\t]*<meta\\b[^>]*${SITE_URL_TOKEN}[^>]*>\\r?\\n?`, 'g'), '');
}

/** Returns the number of segments in a base path: 0 for `/`, 1 for `/game-of-life/`. */
export function countSegments(basePath: string): number {
  return basePath.split('/').filter(Boolean).length;
}

/**
 * Returns 404.html set to keep a base path's segments when it redirects a deep link into the app.
 * @throws `Error` if the page has no `var baseSegments = <number>;` to set.
 */
export function render404(html: string, basePath: string): string {
  const pattern = /var baseSegments = \d+;/;
  if (!pattern.test(html)) throw new Error('404.html has no `var baseSegments = <number>;` to set');
  return html.replace(pattern, `var baseSegments = ${countSegments(basePath)};`);
}

/**
 * Returns a Vite plugin that puts the site's address in index.html's link-preview tags, publishes
 * index.html again as each of {@link PAGE_COPIES}, and sets the built 404.html to keep the base
 * path's segments.
 * @throws `Error` if the settings are invalid, or, when it builds, if the build has no index.html
 * or output directory.
 */
export function hosting(settings: HostingSettings): Plugin {
  const site = readSiteUrl(settings.SITE_URL);
  const basePath = readBasePath(settings);
  return {
    name: 'game-of-life:hosting',
    // After Vite's HTML plugin adds index.html to the bundle.
    enforce: 'post',
    transformIndexHtml: {
      // Before the language shells copy the page.
      order: 'pre',
      handler: (html: string): string => renderSiteUrl(html, site),
    },
    generateBundle(_options, bundle): void {
      const page = bundle['index.html'];
      if (page?.type !== 'asset')
        throw new Error('The build has no index.html to publish at /play.');
      for (const fileName of PAGE_COPIES)
        this.emitFile({ type: 'asset', fileName, source: page.source });
    },
    async writeBundle(options): Promise<void> {
      if (!options.dir) throw new Error('The build has no output directory for 404.html.');
      const file = path.join(options.dir, '404.html');
      await writeFile(file, render404(await readFile(file, 'utf8'), basePath));
    },
  };
}
