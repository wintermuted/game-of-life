// What search engines read at the site's root, robots.txt and sitemap.xml, following the search
// standard in wintermuted/corpo (search/STANDARD.md) and its ADR 0010.
//
// The sitemap comes from the router: SEARCH_ROUTES lists every path in App.tsx, each either listed
// or left out with the reason, and search.spec.ts fails when App.tsx has a path it doesn't list.
// The build also fails when it writes an HTML page that's neither a route's nor in
// LEFT_OUT_FILES, so no page is listed or left out by accident.
import { execFileSync } from 'node:child_process';
import type { Plugin } from 'vite';
import { type HostingSettings, readSiteUrl } from './hosting';

/** A path of the app's router that search engines may index, so the sitemap lists it. */
export interface ListedRoute {
  /** The route's path, as `App.tsx` gives it, such as `/play`. */
  path: string;
  /**
   * The files and folders the page's content comes from, relative to the app's folder, which date
   * its `lastmod`. The HTML the server sends, `index.html`, takes its title and description from
   * the English catalog, so every page lists both.
   */
  sources: readonly string[];
}

/** A path of the app's router that the sitemap leaves out. */
export interface LeftOutRoute {
  /** The route's path, as `App.tsx` gives it, or `*` for every path no other route matches. */
  path: string;
  /** Why search engines shouldn't index it. */
  leftOut: string;
}

/** A path of the app's router, and whether the sitemap lists it. */
export type SearchRoute = ListedRoute | LeftOutRoute;

/** A page the build writes that isn't a route's own page, and why the sitemap leaves it out. */
export interface LeftOutFile {
  /** The page's file names in the build, relative to its folder. */
  pattern: RegExp;
  /** Why search engines shouldn't index it. */
  leftOut: string;
}

/** A page the sitemap lists. */
export interface SitemapEntry {
  /** The page's canonical URL. */
  url: string;
  /**
   * When the page's content last changed, as an ISO 8601 date and time such as
   * `2026-12-29T11:01:03-08:00`, or `undefined` when the build can't tell.
   */
  lastmod?: string;
}

const PAGE = ['index.html', 'src/i18n/locales/en.ts'];
const COMPONENTS = 'src/app/components';

/** Every path of the app's router, as `App.tsx` gives it, and whether the sitemap lists it. */
export const SEARCH_ROUTES: readonly SearchRoute[] = [
  {
    path: '/',
    sources: [
      ...PAGE,
      `${COMPONENTS}/Landing.tsx`,
      `${COMPONENTS}/LandingSimulation.tsx`,
      `${COMPONENTS}/landingShowcaseGrid.ts`,
    ],
  },
  {
    path: '/play',
    sources: [...PAGE, `${COMPONENTS}/Home.tsx`, `${COMPONENTS}/playground`],
  },
  { path: '/play/select', sources: [...PAGE, `${COMPONENTS}/PlayStart.tsx`] },
  {
    path: '/explore',
    sources: [
      ...PAGE,
      `${COMPONENTS}/Explore.tsx`,
      `${COMPONENTS}/explore`,
      '../core/src/data/patterns.ts',
    ],
  },
  { path: '/about', sources: [...PAGE, `${COMPONENTS}/About.tsx`] },
  {
    path: '/profile',
    leftOut: "A view of the reader's own data: their name, favorites and saved boards.",
  },
  { path: '/settings', leftOut: "A view of the reader's own data: their settings and backups." },
  {
    path: '/account',
    leftOut: "A view of the reader's own account, which the static site only shows signed out.",
  },
  { path: '/account/boards', leftOut: "A view of the reader's own data: their saved boards." },
  { path: '/sign-out', leftOut: 'Signs the reader out. It has nothing to find in a search.' },
  { path: '*', leftOut: "Every unknown path, which shows the app's not-found view." },
];

/** The pages the build writes that aren't a route's own page, and why the sitemap leaves them out. */
export const LEFT_OUT_FILES: readonly LeftOutFile[] = [
  {
    pattern: /^play\/index\.html$/,
    leftOut: '/play/ is the same page as /play, for hosts that serve no extensionless URLs.',
  },
  {
    pattern: /^index\.[A-Za-z]+(?:-[A-Za-z0-9]+)*\.html$/,
    leftOut:
      'A language shell, which the English shell moves readers to. Its address is technical, so the standard leaves it out, without hreflang.',
  },
];

/** Returns whether a route is one the sitemap lists. */
export function isListed(route: SearchRoute): route is ListedRoute {
  return 'sources' in route;
}

/**
 * Returns `robots.txt`: every crawler may read every page, for search results and for AI answers.
 * It says nothing about AI training, which neither grants nor refuses permission, and blocks no
 * crawler (corpo ADR 0010).
 * @param site - The site's address, ending in a slash, which the `Sitemap` line names.
 */
export function robotsTxt(site: string): string {
  return [
    'User-agent: *',
    'Content-Signal: search=yes, ai-input=yes',
    'Allow: /',
    '',
    `Sitemap: ${new URL('sitemap.xml', site).href}`,
    '',
  ].join('\n');
}

/**
 * Returns the address a route's page is served at.
 * @param path - The route's path, as `App.tsx` gives it.
 * @param site - The site's address, ending in a slash.
 */
export function routeUrl(path: string, site: string): string {
  return new URL(path.replace(/^\//, ''), site).href;
}

/**
 * Returns the address Cloudflare serves a built page at, with `wrangler.jsonc`'s
 * `"html_handling": "auto-trailing-slash"`: `index.html` at its folder, and any other page without
 * `.html`, so `play.html` is `/play`.
 * @param file - The page's path in the build, with `/` between folders.
 * @param site - The site's address, ending in a slash.
 */
export function fileUrl(file: string, site: string): string {
  return new URL(file.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, ''), site).href;
}

/**
 * Returns the pages the sitemap lists: each listed route, at its address.
 * @param files - Every file the build writes, relative to its folder.
 * @param site - The site's address, ending in a slash.
 * @param routes - The router's paths. Defaults to {@link SEARCH_ROUTES}.
 * @throws `Error` if the build writes an HTML page that's neither a route's own page nor in
 * {@link LEFT_OUT_FILES}, or if no route is listed.
 */
export function sitemapRoutes(
  files: readonly string[],
  site: string,
  routes: readonly SearchRoute[] = SEARCH_ROUTES,
): (ListedRoute & { url: string })[] {
  const routeUrls = new Set(routes.map(({ path }) => routeUrl(path, site)));
  for (const file of files.filter((name) => name.endsWith('.html'))) {
    const known =
      routeUrls.has(fileUrl(file, site)) ||
      LEFT_OUT_FILES.some(({ pattern }) => pattern.test(file));
    if (!known)
      throw new Error(
        `The build writes ${file}, which search.ts neither lists nor leaves out. Add its route to SEARCH_ROUTES or the file to LEFT_OUT_FILES.`,
      );
  }
  const listed = routes
    .filter(isListed)
    .map((route) => ({ ...route, url: routeUrl(route.path, site) }));
  if (listed.length === 0) throw new Error('The sitemap has no page to list.');
  return listed;
}

/** Returns text with the characters that are special in XML escaped. */
function escapeXml(text: string): string {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
  };
  return text.replace(/[&<>"']/g, (character) => entities[character]);
}

/**
 * Returns `sitemap.xml` listing the pages. A page whose `lastmod` isn't known has none, since
 * search engines stop trusting dates that are wrong. It has no `priority` or `changefreq`, which
 * Google ignores, and no `hreflang` alternates, since no language has its own addresses.
 */
export function sitemapXml(entries: readonly SitemapEntry[]): string {
  const urls = entries.flatMap(({ url, lastmod }) => [
    '  <url>',
    `    <loc>${escapeXml(url)}</loc>`,
    ...(lastmod === undefined ? [] : [`    <lastmod>${escapeXml(lastmod)}</lastmod>`]),
    '  </url>',
  ]);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * Returns when any of the files or folders last changed: the date of the newest Git commit to
 * them, which is never the build's own date. It follows first parents only, so a change merged
 * from a branch dates to its merge, when it reached the site, not to the branch's commit.
 * @param paths - The files and folders, relative to `cwd`.
 * @param cwd - The folder to run Git in, inside the repository.
 * @returns The commit's date as an ISO 8601 date and time, or `undefined` when Git can't say: no
 * paths, no commit to them, no Git, or a shallow clone, such as `actions/checkout`'s default,
 * which would date every file to the newest commit.
 */
export function lastChange(paths: readonly string[], cwd: string): string | undefined {
  if (paths.length === 0) return undefined;
  const git = (...args: string[]): string =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  try {
    if (git('rev-parse', '--is-shallow-repository') !== 'false') return undefined;
    return git('log', '-1', '--first-parent', '--format=%cI', '--', ...paths) || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Returns a Vite plugin that adds `robots.txt` and `sitemap.xml` to the build, once every other
 * page is in it. Both need the site's address for absolute URLs, so a build without `SITE_URL`,
 * such as a local or test build, has neither.
 * @param settings - The deploy settings, of which it reads `SITE_URL`.
 * @param routes - The router's paths. Defaults to {@link SEARCH_ROUTES}.
 * @throws `Error` if `SITE_URL` is invalid, or, from the build, as {@link sitemapRoutes} does.
 */
export function searchFiles(
  settings: HostingSettings,
  routes: readonly SearchRoute[] = SEARCH_ROUTES,
): Plugin {
  const site = readSiteUrl(settings.SITE_URL);
  let root = '';
  return {
    name: 'game-of-life:search-files',
    apply: 'build',
    enforce: 'post',
    configResolved(config): void {
      root = config.root;
    },
    generateBundle: {
      // After the hosting and language shell plugins add their pages.
      order: 'post',
      handler(_options, bundle): void {
        if (!site) return;
        const entries = sitemapRoutes(Object.keys(bundle), site, routes).map(
          ({ url, sources }) => ({
            url,
            lastmod: lastChange(sources, root),
          }),
        );
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsTxt(site) });
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemapXml(entries) });
      },
    },
  };
}
