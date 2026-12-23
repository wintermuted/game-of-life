import i18next from 'i18next';
import type { Plugin } from 'vite';
import en from './locales/en';
import es from './locales/es';

/** The app shell's text in one language. The shell is the HTML page the app starts in. */
export interface ShellText {
  /** The language's code, for `<html lang>` and the shell's file name. */
  language: string;
  /** The language's writing direction, for `<html dir>`. */
  dir: 'ltr' | 'rtl';
  /** The page title, which social previews show too. */
  title: string;
  /** The site name that social previews show. */
  siteName: string;
  /** The description that search results and social previews show. */
  description: string;
  /** What the page says when JavaScript is off. */
  noscript: string;
}

/** The app shell's text from each catalog the app ships. English, the source, is first. */
export const SHELL_TEXT: readonly ShellText[] = Object.entries({ en, es }).map(
  ([language, { app }]) => ({
    language,
    dir: i18next.dir(language),
    title: app.documentTitle,
    siteName: app.title,
    description: app.description,
    noscript: app.noscript,
  }),
);

/** Each placeholder that `index.html` holds, with the shell text that replaces it. */
const PLACEHOLDERS = new Map<string, (text: ShellText) => string>([
  ['%SHELL_LANG%', (text) => text.language],
  ['%SHELL_DIR%', (text) => text.dir],
  ['%SHELL_TITLE%', (text) => text.title],
  ['%SHELL_SITE_NAME%', (text) => text.siteName],
  ['%SHELL_DESCRIPTION%', (text) => text.description],
  ['%SHELL_NOSCRIPT%', (text) => text.noscript],
]);

/** Returns text with HTML special characters escaped as numeric character references. */
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

/**
 * Returns an HTML page with its shell placeholders, such as `%SHELL_TITLE%`, replaced by one
 * language's text, escaped for HTML.
 *
 * @throws `Error` if the page holds a `%SHELL_…%` placeholder that has no text.
 */
export function renderShell(html: string, text: ShellText): string {
  return html.replace(/%SHELL_[A-Z_]+%/g, (placeholder) => {
    const value = PLACEHOLDERS.get(placeholder);
    if (!value) throw new Error(`index.html has an unknown placeholder, ${placeholder}.`);
    return escapeHtml(value(text));
  });
}

/**
 * Returns the Vite plugin that fills `index.html`'s shell placeholders from the catalogs.
 *
 * The development server and the build's `index.html` get the first language's text. The build
 * also writes `index.<language>.html` for every language, which the hosted server chooses
 * between by `Accept-Language`. Those copies are made before Vite resolves the URLs of files it
 * bundles, so the build fails if `index.html` links anything but public files.
 *
 * @param texts - The shell text in each language, the source language first. Defaults to
 * {@link SHELL_TEXT}.
 */
export function localizedShell(texts: readonly ShellText[] = SHELL_TEXT): Plugin {
  let template: string | undefined;
  return {
    name: 'game-of-life:localized-shell',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html: string): string {
        template = html;
        return renderShell(html, texts[0]);
      },
    },
    generateBundle(): void {
      if (template === undefined) throw new Error('The build has no index.html to localize.');
      if (/__VITE_(?:PUBLIC_)?ASSET__/.test(template))
        throw new Error('index.html links a bundled file. The language shells need public files.');
      for (const text of texts) {
        this.emitFile({
          type: 'asset',
          fileName: `index.${text.language}.html`,
          source: renderShell(template, text),
        });
      }
    },
  };
}
