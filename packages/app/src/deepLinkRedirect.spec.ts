// Runs 404.html's redirect, which GitHub Pages serves for every deep link, and then index.html's
// route restore, against a stand-in for the browser, at a domain root and under paths.
import { runInNewContext } from 'node:vm';
import { describe, expect, test } from 'vitest';
import indexHtml from '../index.html?raw';
import redirectHtml from '../public/404.html?raw';
import { render404 } from './hosting';

const ORIGIN = 'https://example.org';

/** Returns the text of the first script in `html` that contains `marker`. */
function scriptWith(html: string, marker: string): string {
  const scripts = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('script');
  const text = [...scripts]
    .map((script) => script.textContent ?? '')
    .find((t) => t.includes(marker));
  if (!text) throw new Error(`No script contains ${marker}`);
  return text;
}

const restoreScript = scriptWith(indexHtml, 'history.replaceState');

/**
 * Returns where 404.html sends a reader who opens `url`, without the origin.
 * @param url - The address the reader opens.
 * @param page - The 404.html the host serves. Defaults to the source file, before a build sets
 * its base path.
 */
function redirectFrom(url: string, page = redirectHtml): string {
  const { protocol, hostname, port, pathname, search, hash } = new URL(url, ORIGIN);
  let to = '';
  runInNewContext(scriptWith(page, 'pathSegmentsToKeep'), {
    window: {
      location: {
        protocol,
        hostname,
        port,
        pathname,
        search,
        hash,
        replace: (next: string) => (to = next),
      },
    },
  });
  expect(to.startsWith(`${ORIGIN}/`)).toBe(true);
  return to.slice(ORIGIN.length);
}

/** Returns the address index.html's route script puts in the address bar at `url`. */
function restoredAt(url: string): string {
  const { pathname, search, hash } = new URL(url, ORIGIN);
  let restored = url;
  runInNewContext(restoreScript, {
    window: {
      location: { pathname, search, hash },
      history: { replaceState: (_state: unknown, _title: unknown, to: string) => (restored = to) },
    },
  });
  return restored;
}

test('the source 404.html keeps no segments, as at a domain root', () => {
  expect(redirectFrom('/explore')).toBe('/?/explore');
  expect(redirectFrom('/explore')).toBe(redirectFrom('/explore', render404(redirectHtml, '/')));
});

describe.each(['/', '/repo-name/', '/org/repo-name/'])(
  'the deep-link redirect in 404.html built for %s',
  (base) => {
    const page = render404(redirectHtml, base);

    test.each([
      ['explore', '?/explore'],
      ['patterns/glider?x=1&y=2#cell', '?/patterns/glider&x=1~and~y=2#cell'],
      // A route that only looks like a preview stays in production.
      ['patterns/pr-12', '?/patterns/pr-12'],
    ])('keeps the production deep link %s under the base', (route, to) => {
      expect(redirectFrom(base + route, page)).toBe(base + to);
    });

    test.each([
      ['previews/pr-319/about', 'previews/pr-319/?/about'],
      [
        'previews/pr-319/patterns/glider?x=1&y=2#cell',
        'previews/pr-319/?/patterns/glider&x=1~and~y=2#cell',
      ],
      ['previews/pr-319', 'previews/pr-319/?/'],
    ])('keeps the preview deep link %s in its preview', (route, to) => {
      expect(redirectFrom(base + route, page)).toBe(base + to);
    });

    test.each([
      'explore',
      'patterns/glider?x=1&y=2#cell',
      'previews/pr-319/about',
      'previews/pr-319/patterns/glider?x=1&y=2#cell',
    ])('opens %s once the app restores the route', (route) => {
      expect(restoredAt(redirectFrom(base + route, page))).toBe(base + route);
    });
  },
);
