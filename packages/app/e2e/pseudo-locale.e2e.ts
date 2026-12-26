// Loads every page reachable without signing in in both pseudo-locales and fails on text
// that did not come from a catalog, a wrong <html lang> or dir, and sideways scrolling.
// It also fails when Explore cuts off a ruleset badge.
// Run with `npx nx run @game-of-life/app:pseudo-locale`.
import { expect, test, type Page } from '@playwright/test';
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

/**
 * Lists the ruleset badges whose text runs past the edge of a box that clips it. A scroll
 * container ends the search, since its content can be scrolled into view.
 *
 * @returns One entry per cut badge, with its text and how many pixels it loses.
 */
async function findCutRulesetBadges(page: Page): Promise<string[]> {
  return page.locator('.explore-pattern-ruleset-badge').evaluateAll((badges) =>
    badges.flatMap((badge) => {
      let left = -Infinity;
      let right = Infinity;
      for (
        let node: Element | null = badge;
        node && node !== document.body;
        node = node.parentElement
      ) {
        const { overflowX } = getComputedStyle(node);
        if (node !== badge && (overflowX === 'auto' || overflowX === 'scroll')) break;
        if (overflowX === 'hidden' || overflowX === 'clip') {
          const start = node.getBoundingClientRect().left + node.clientLeft;
          left = Math.max(left, start);
          right = Math.min(right, start + node.clientWidth);
        }
      }
      const range = document.createRange();
      range.selectNodeContents(badge);
      const text = range.getBoundingClientRect();
      const hidden = Math.max(0, left - text.left) + Math.max(0, text.right - right);
      return hidden > 1 ? [`"${badge.textContent?.trim()}" loses ${Math.round(hidden)}px`] : [];
    }),
  );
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

// A ruleset's name and notation can be wider than a card or a table column, and the badge has
// to wrap rather than lose the end of the notation.
for (const locale of LOCALES) {
  for (const view of ['cards', 'table'] as const) {
    test(`explore shows whole ruleset badges in the ${view} view in ${locale}`, async ({
      page,
    }) => {
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`explore?lng=${locale}&view=${view}`);
        await page.locator('.explore-pattern-ruleset-badge').first().waitFor();
        expect(await findCutRulesetBadges(page), `at ${width}px wide`).toStrictEqual([]);
      }
    });
  }
}
