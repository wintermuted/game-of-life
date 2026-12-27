import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LANGUAGE_OPTIONS } from '@game-of-life/i18n';
import type { Plugin } from 'vite';
import { describe, expect, test } from 'vitest';
import en from './locales/en';
import es from './locales/es';
import { localizedShell, renderShell, SHELL_TEXT } from './shell';

const indexHtml = readFileSync(resolve(import.meta.dirname, '../../index.html'), 'utf8');

function shellParts(html: string) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const content = (selector: string) => page.querySelector(selector)?.getAttribute('content');
  return {
    lang: page.documentElement.lang,
    dir: page.documentElement.dir,
    title: page.title,
    description: content('meta[name="description"]'),
    siteName: content('meta[property="og:site_name"]'),
    ogTitle: content('meta[property="og:title"]'),
    ogDescription: content('meta[property="og:description"]'),
    twitterTitle: content('meta[name="twitter:title"]'),
    twitterDescription: content('meta[name="twitter:description"]'),
    noscript: page.querySelector('noscript')?.textContent,
  };
}

describe('shell', () => {
  test('has text for every language the app offers, English first', () => {
    expect(SHELL_TEXT.map(({ language }) => language)).toStrictEqual(
      LANGUAGE_OPTIONS.map(({ value }) => value),
    );
  });

  test.each([
    ['en', en],
    ['es', es],
  ])('fills index.html with the %s catalog', (language, catalog) => {
    const text = SHELL_TEXT.find((shell) => shell.language === language)!;
    const html = renderShell(indexHtml, text);

    expect(html).not.toContain('%SHELL_');
    expect(shellParts(html)).toStrictEqual({
      lang: language,
      dir: 'ltr',
      title: catalog.app.documentTitle,
      description: catalog.app.description,
      siteName: catalog.app.title,
      ogTitle: catalog.app.documentTitle,
      ogDescription: catalog.app.description,
      twitterTitle: catalog.app.documentTitle,
      twitterDescription: catalog.app.description,
      noscript: catalog.app.noscript,
    });
  });

  test('escapes text and rejects a placeholder it has no text for', () => {
    const text = { ...SHELL_TEXT[0], title: 'Say "hi"', noscript: '<b> & </b>' };

    expect(renderShell('<p title="%SHELL_TITLE%">%SHELL_NOSCRIPT%</p>', text)).toBe(
      '<p title="Say &#34;hi&#34;">&#60;b&#62; &#38; &#60;/b&#62;</p>',
    );
    expect(() => renderShell('<p>%SHELL_SUBTITLE%</p>', text)).toThrow('%SHELL_SUBTITLE%');
  });

  test('the plugin serves English and writes a shell for each language', () => {
    const { handler, generateBundle } = hooks(localizedShell());
    const emitted: unknown[] = [];
    const languages = SHELL_TEXT.map((text) => text.language);

    expect(() => generateBundle.call({ emitFile: () => undefined })).toThrow('no index.html');
    expect(handler(indexHtml)).toBe(renderShell(indexHtml, SHELL_TEXT[0], languages));
    generateBundle.call({ emitFile: (file) => emitted.push(file) });
    expect(emitted).toStrictEqual(
      SHELL_TEXT.map((text) => ({
        type: 'asset',
        fileName: `index.${text.language}.html`,
        source: renderShell(indexHtml, text, languages),
      })),
    );
  });

  test('the development server lists no other shell, so its page never moves', () => {
    const { handler } = hooks(localizedShell());

    expect(handler('<i>%SHELL_LANGUAGES%</i>', { server: {} })).toBe('<i>en</i>');
    expect(handler('<i>%SHELL_LANGUAGES%</i>')).toBe('<i>en es</i>');
  });

  test('the plugin fails the build when index.html links a file Vite bundles', () => {
    const { handler, generateBundle } = hooks(localizedShell());

    handler('<link rel="icon" href="__VITE_ASSET__a1b2c3__" />');
    expect(() => generateBundle.call({ emitFile: () => undefined })).toThrow('bundled file');
  });
});

function hooks(plugin: Plugin) {
  const { handler } = plugin.transformIndexHtml as unknown as {
    handler: (html: string, context?: { server?: unknown }) => string;
  };
  const generateBundle = plugin.generateBundle as unknown as (this: {
    emitFile: (file: unknown) => void;
  }) => void;
  return { handler, generateBundle };
}
