// Runs 404.html's redirect, which GitHub Pages serves for every deep link, and then index.html's
// route restore, against a stand-in for the browser.
import { runInNewContext } from 'node:vm';
import { describe, expect, test } from 'vitest';
import indexHtml from '../index.html?raw';
import redirectHtml from '../public/404.html?raw';

const ORIGIN = 'https://wintermuted.github.io';

/** Returns the text of the first script in `html` that contains `marker`. */
function scriptWith(html: string, marker: string): string {
  const scripts = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('script');
  const text = [...scripts]
    .map((script) => script.textContent ?? '')
    .find((t) => t.includes(marker));
  if (!text) throw new Error(`No script contains ${marker}`);
  return text;
}

const redirectScript = scriptWith(redirectHtml, 'pathSegmentsToKeep');
const restoreScript = scriptWith(indexHtml, 'history.replaceState');

/** Returns where 404.html sends a reader who opens `url`, without the origin. */
function redirectFrom(url: string): string {
  const { protocol, hostname, port, pathname, search, hash } = new URL(url, ORIGIN);
  let to = '';
  runInNewContext(redirectScript, {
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

describe('the deep-link redirect in 404.html', () => {
  test.each([
    ['/game-of-life/explore', '/game-of-life/?/explore'],
    [
      '/game-of-life/patterns/glider?x=1&y=2#cell',
      '/game-of-life/?/patterns/glider&x=1~and~y=2#cell',
    ],
    // A route that only looks like a preview stays in production.
    ['/game-of-life/patterns/pr-12', '/game-of-life/?/patterns/pr-12'],
  ])('keeps the production deep link %s in production', (url, to) => {
    expect(redirectFrom(url)).toBe(to);
  });

  test.each([
    ['/game-of-life/previews/pr-319/about', '/game-of-life/previews/pr-319/?/about'],
    [
      '/game-of-life/previews/pr-319/patterns/glider?x=1&y=2#cell',
      '/game-of-life/previews/pr-319/?/patterns/glider&x=1~and~y=2#cell',
    ],
    ['/game-of-life/previews/pr-319', '/game-of-life/previews/pr-319/?/'],
  ])('keeps the preview deep link %s in its preview', (url, to) => {
    expect(redirectFrom(url)).toBe(to);
  });

  test.each([
    '/game-of-life/explore',
    '/game-of-life/patterns/glider?x=1&y=2#cell',
    '/game-of-life/previews/pr-319/about',
    '/game-of-life/previews/pr-319/patterns/glider?x=1&y=2#cell',
  ])('opens %s once the app restores the route', (url) => {
    expect(restoredAt(redirectFrom(url))).toBe(url);
  });
});
