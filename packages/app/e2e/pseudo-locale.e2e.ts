// Loads every page reachable without signing in in both pseudo-locales and fails on text
// that did not come from a catalog, a wrong <html lang> or dir, and sideways scrolling.
// Run with `npx nx run @game-of-life/app:pseudo-locale`.
import { test } from '@playwright/test';
import { expectPseudoLocalized } from '../../../tools/i18n/pseudo-locale-page';
import { CATALOG_CONTENT } from './catalogContent';
import { PAGES } from './routes.mjs';

const LOCALES = ['en-XA', 'en-Arab'] as const;

for (const { name, route } of PAGES) {
  for (const locale of LOCALES) {
    test(`${name} works in ${locale}`, async ({ page }) => {
      await expectPseudoLocalized(page, route || './', {
        locale,
        allow: CATALOG_CONTENT,
        ready: async (readyPage) => {
          await readyPage.locator('main').waitFor();
          await readyPage.waitForLoadState('networkidle');
        },
      });
    });
  }
}
