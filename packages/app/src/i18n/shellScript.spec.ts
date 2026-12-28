// Runs index.html's two head scripts, which move a static host's English shell to the reader's
// language's shell and then restore the route, against a stand-in for the browser, at a domain
// root and under a path.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { LANGUAGE_STORAGE_KEY } from '@game-of-life/i18n';
import { describe, expect, test } from 'vitest';
import { renderShell, SHELL_TEXT } from './shell';

const indexHtml = readFileSync(resolve(import.meta.dirname, '../../index.html'), 'utf8');
const LANGUAGES = SHELL_TEXT.map((text) => text.language);

interface Reader {
  /** The shell the host served. Defaults to English. */
  shell?: string;
  /** The languages the page lists. Defaults to every shell's, as a build writes them. */
  languages?: readonly string[];
  /** `navigator.languages`. Defaults to `['en-US']`. */
  browser?: readonly string[];
  /** The saved language choice, or `'blocked'` when storage throws. */
  saved?: string | null;
}

/** Runs the shell scripts of a build served under `base`. */
function shellAt(base: string) {
  /** Returns a shell's head scripts: the language move first, then the route restore. */
  function headScripts(shell: string, languages: readonly string[]): string[] {
    const text = SHELL_TEXT.find(({ language }) => language === shell)!;
    const html = renderShell(indexHtml, text, languages).replaceAll('%BASE_URL%', base);
    const page = new DOMParser().parseFromString(html, 'text/html');
    return [...page.head.querySelectorAll('script')].map((script) => script.textContent ?? '');
  }

  function locationOf(url: string, onChange: (to: string) => void) {
    const { pathname, search, hash } = new URL(url, 'https://example.org');
    return { pathname, search, hash, replace: onChange };
  }

  /** Returns where the shell's first script moves the reader from `url`, if anywhere. */
  function moveFrom(url: string, reader: Reader = {}): string | undefined {
    const { shell = 'en', languages = LANGUAGES, browser = ['en-US'], saved = null } = reader;
    let movedTo: string | undefined;
    runInNewContext(headScripts(shell, languages)[0], {
      window: {
        location: locationOf(url, (to) => (movedTo = to)),
        localStorage: {
          getItem: (key: string) => {
            if (saved === 'blocked') throw new Error('SecurityError');
            return key === LANGUAGE_STORAGE_KEY ? saved : null;
          },
        },
      },
      navigator: { languages: browser },
    });
    return movedTo;
  }

  /** Returns the URL the shell's route script restores at `url`, or `url` when it keeps it. */
  function restoredAt(url: string, shell = 'es'): string {
    let restored = url;
    runInNewContext(headScripts(shell, LANGUAGES)[1], {
      window: {
        location: locationOf(url, () => undefined),
        history: {
          replaceState: (_state: unknown, _title: unknown, to: string) => (restored = to),
        },
      },
    });
    return restored;
  }

  return { moveFrom, restoredAt };
}

describe.each(['/', '/repo-name/'])('the English shell on a static host under %s', (base) => {
  const { moveFrom, restoredAt } = shellAt(base);

  test.each([
    [base, `${base}index.es.html?/`],
    [
      `${base}patterns/glider?x=1&y=2#cell`,
      `${base}index.es.html?/patterns/glider&x=1~and~y=2#cell`,
    ],
    // GitHub Pages answers a route with 404.html, which moves to the base in this form.
    [`${base}?/play&x=1~and~y=2`, `${base}index.es.html?/play&x=1~and~y=2`],
  ])('moves a Spanish reader at %s to the Spanish shell', (url, to) => {
    expect(moveFrom(url, { browser: ['es-ES', 'es'] })).toBe(to);
  });

  test.each([
    [base, base],
    [`${base}patterns/glider?x=1&y=2#cell`, `${base}patterns/glider?x=1&y=2#cell`],
    [`${base}?/play&x=1~and~y=2`, `${base}play?x=1&y=2`],
  ])('keeps the route from %s in the Spanish shell', (url, route) => {
    expect(restoredAt(moveFrom(url, { browser: ['es'] })!)).toBe(route);
  });

  test('picks the language the way the app does: ?lng=, then the saved choice, then the browser', () => {
    const spanish = `${base}index.es.html?/play&lng=es`;
    expect(moveFrom(`${base}play?lng=es`, { saved: 'en' })).toBe(spanish);
    expect(moveFrom(`${base}?/play&a=1~and~lng=es`)).toBe(
      `${base}index.es.html?/play&a=1~and~lng=es`,
    );
    expect(moveFrom(`${base}play?lng=en`, { saved: 'es' })).toBeUndefined();
    expect(moveFrom(base, { saved: 'es' })).toBe(`${base}index.es.html?/`);
    expect(moveFrom(base, { saved: 'en', browser: ['es'] })).toBeUndefined();
    expect(moveFrom(base, { saved: 'blocked', browser: ['es'] })).toBe(`${base}index.es.html?/`);
  });

  test('prefers a browser language that matches exactly, as i18next does', () => {
    expect(moveFrom(base, { browser: ['es-MX', 'en'] })).toBeUndefined();
    expect(moveFrom(base, { browser: ['es-MX', 'en-GB'] })).toBe(`${base}index.es.html?/`);
  });

  test('stays English for a language with no shell, such as French or a pseudo-locale', () => {
    expect(moveFrom(base, { browser: ['fr-FR', 'fr'] })).toBeUndefined();
    expect(moveFrom(`${base}play?lng=en-XA`)).toBeUndefined();
  });

  test('never moves twice, so it cannot loop', () => {
    const spanish = { browser: ['es'] };
    expect(moveFrom(`${base}index.es.html?/play`, { ...spanish, shell: 'es' })).toBeUndefined();
    expect(moveFrom(base, { shell: 'es', saved: 'en' })).toBeUndefined();
    // A host that answers a missing shell with the English one.
    expect(moveFrom(`${base}index.es.html?/play`, spanish)).toBeUndefined();
    // The development server has no other shells.
    expect(moveFrom(base, { ...spanish, languages: ['en'] })).toBeUndefined();
  });

  test('moves from /play/, where a host without extensionless URLs serves play/index.html', () => {
    expect(restoredAt(moveFrom(`${base}play/?speed=2`, { browser: ['es'] })!)).toBe(
      `${base}play/?speed=2`,
    );
  });

  test('restores a route in the English shell as before', () => {
    expect(restoredAt(`${base}?/play&x=1~and~y=2`, 'en')).toBe(`${base}play?x=1&y=2`);
    expect(restoredAt(`${base}play`, 'en')).toBe(`${base}play`);
  });
});

test('never moves from a page outside the base path', () => {
  expect(shellAt('/repo-name/').moveFrom('/elsewhere/', { browser: ['es'] })).toBeUndefined();
});
