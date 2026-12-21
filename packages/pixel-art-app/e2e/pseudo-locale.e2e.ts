// Loads each Pixel Art Builder view and dialog in both pseudo-locales and fails on text that
// did not come from a catalog, a wrong <html lang> or dir, and sideways scrolling.
// Run with `npx nx run @game-of-life/pixel-art-app:pseudo-locale`.
import { test, type Page } from '@playwright/test';
import { pseudoLocalizeCatalog, type PseudoLocale } from '../../i18n/src/pseudo-locale';
import { expectPseudoLocalized } from '../../../tools/i18n/pseudo-locale-page';
import en from '../src/i18n/locales/en';

const LOCALES: PseudoLocale[] = ['en-XA', 'en-Arab'];

/** Escapes text for use inside a regular expression. */
function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Returns an English message as the pseudo-locale shows it, so a view can be opened by the
 * name it has on screen. Only messages without interpolation can be matched exactly.
 */
function shown(locale: PseudoLocale, pick: (catalog: typeof en) => string): string {
  return pick(pseudoLocalizeCatalog(en, locale));
}

/**
 * Matches the value a message has in place of `{{variable}}`, such as the artwork name in
 * `Open example {{name}}`, and nothing else in it.
 */
function valueIn(
  locale: PseudoLocale,
  pick: (catalog: typeof en) => string,
  variable: string,
): RegExp {
  const [before, after] = shown(locale, pick).split(`{{${variable}}}`);
  return new RegExp(`(?<=${escaped(before)}).+?(?=${escaped(after)})`);
}

/** The text that may stay English on every view. */
function allowedText(locale: PseudoLocale): RegExp[] {
  return [
    // Example artwork names are titles, which stay as written in every language. Accessible
    // names that put a title inside a translated sentence show it as written.
    valueIn(locale, (catalog) => catalog.gallery.open, 'name'),
    // Color codes follow the swatch names in their tooltips.
    /#[0-9a-f]{6}\b/i,
    // Shortcut key names stay as typed in every language (`isKeyboardKey` in i18n/config.ts).
    // The en-Arab text wraps them in bidirectional control characters (U+202A to U+202E).
    /\([\u202A-\u202E]*(?:Ctrl\+)?(?:Shift\+)?[A-Z][\u202A-\u202E]*\)/,
  ];
}

// The dialogs come from `@wintermuted/ui-react`, whose close button has fixed English text
// until the release with `Dialog closeLabel` (wintermuted/wintermuted-ui#169). Tracked in
// https://github.com/wintermuted/wintermuted-ui/issues/166 (label: i18n). Remove these when the
// app passes the translated label.
const DIALOG_TEXT: RegExp[] = [/\bClose dialog\b/, /\bClose\b/];

/** The name of a button or tab, as `shown` gives it. */
function named(page: Page, role: 'button' | 'tab' | 'dialog', name: string) {
  return page.getByRole(role, { name, exact: true });
}

// Each view is reached from the editor with the pointer, like the accessibility check does.
// The canvas panel entry (canvas.html) needs Copilot canvas credentials and cannot be opened
// from a browser on its own.
const VIEWS: {
  name: string;
  open: (page: Page, locale: PseudoLocale) => Promise<void>;
  allow?: RegExp[];
}[] = [
  { name: 'editor', open: async () => {} },
  {
    name: 'examples tab',
    open: (page, locale) =>
      named(
        page,
        'tab',
        shown(locale, (catalog) => catalog.app.tabs.examples),
      ).click(),
  },
  {
    name: 'combine tab',
    open: (page, locale) =>
      named(
        page,
        'tab',
        shown(locale, (catalog) => catalog.app.tabs.combine),
      ).click(),
  },
  {
    name: 'animated example',
    open: async (page, locale) => {
      await named(
        page,
        'tab',
        shown(locale, (catalog) => catalog.app.tabs.examples),
      ).click();
      // Example names are artwork titles, which stay as written in every language.
      await page
        .getByRole('button', { name: /Knight/ })
        .first()
        .click();
    },
  },
  {
    name: 'new artwork dialog',
    allow: DIALOG_TEXT,
    open: async (page, locale) => {
      await named(
        page,
        'button',
        shown(locale, (catalog) => catalog.document.new),
      ).click();
      await named(
        page,
        'dialog',
        shown(locale, (catalog) => catalog.newDocument.title),
      ).waitFor();
    },
  },
  {
    name: 'spritesheet import dialog',
    allow: DIALOG_TEXT,
    open: async (page, locale) => {
      await named(
        page,
        'button',
        shown(locale, (catalog) => catalog.document.import),
      ).click();
      await named(
        page,
        'button',
        shown(locale, (catalog) => catalog.document.importPng),
      ).click();
      await named(
        page,
        'dialog',
        shown(locale, (catalog) => catalog.document.importSheet),
      ).waitFor();
    },
  },
  {
    name: 'asset credits page',
    open: async (page, locale) => {
      await named(
        page,
        'button',
        shown(locale, (catalog) => catalog.app.assetCredits),
      ).click();
      await named(
        page,
        'button',
        shown(locale, (catalog) => catalog.credits.back),
      ).waitFor();
    },
  },
];

for (const { name, open, allow = [] } of VIEWS) {
  for (const locale of LOCALES) {
    test(`${name} works in ${locale}`, async ({ page }) => {
      await expectPseudoLocalized(page, './', {
        locale,
        allow: [...allowedText(locale), ...allow],
        ready: async (readyPage) => {
          await readyPage.getByRole('heading', { level: 1 }).waitFor();
          await readyPage.waitForLoadState('networkidle');
          await open(readyPage, locale);
        },
      });
    });
  }
}
