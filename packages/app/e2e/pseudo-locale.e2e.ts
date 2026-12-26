// Loads every page reachable without signing in in both pseudo-locales and fails on text
// that did not come from a catalog, a wrong <html lang> or dir, and sideways scrolling.
// Run with `npx nx run @game-of-life/app:pseudo-locale`.
import { test } from '@playwright/test';
import { expectPseudoLocalized } from '../../../tools/i18n/pseudo-locale-page';
import { CATALOG_CONTENT } from './catalogContent';
import { PAGES, SCREENS, STATES } from './routes.mjs';

const LOCALES = ['en-XA', 'en-Arab'] as const;
// Opens each of the states people use, such as menus and dialogs, on a desktop and a phone,
// and checks the page with the state showing.
for (const screen of SCREENS) {
  test.describe(`on a ${screen.name}`, () => {
    test.use(screen.options);
    for (const { name, route, open } of STATES) {
      for (const locale of LOCALES) {
        test(`${name} works in ${locale}`, async ({ page }) => {
          await expectPseudoLocalized(page, route, {
            locale,
            allow: CATALOG_CONTENT,
            ready: async (readyPage) => {
              await readyPage.locator('main').waitFor();
              await readyPage.waitForLoadState('networkidle');
              await open(readyPage);
            },
          });
        });
      }
    }
  });
}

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
