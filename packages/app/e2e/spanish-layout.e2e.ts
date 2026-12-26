// Checks layouts that only Spanish stretches. The pseudo-locales keep pattern and ruleset names
// in English, as content, but Spanish translates them, so Play's pattern details and Profile's
// boards table are checked in Spanish too. Runs with `npx nx run @game-of-life/app:pseudo-locale`.
import { expect, test, type Page } from '@playwright/test';

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 360, height: 740 },
  { width: 320, height: 640 },
];

/**
 * Returns each element matching `selector` whose text runs past its own box, or past its table
 * cell when it is in one, as its text and the overflow in pixels. Text cut short by `overflow:
 * hidden` counts too.
 */
async function findOverflowingText(page: Page, selector: string): Promise<string[]> {
  return page.locator(selector).evaluateAll((elements) =>
    elements.flatMap((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const text = range.getBoundingClientRect();
      const box = (element.closest('td') ?? element).getBoundingClientRect();
      const past = Math.max(text.right - box.right, box.left - text.left);
      return past > 0.5 ? [`${element.textContent?.trim()} (${past.toFixed(1)} px)`] : [];
    }),
  );
}

/** Opens Profile in a language and switches its board sections to the table view. */
async function openProfileTable(page: Page, lng: string, tableLabel: string): Promise<void> {
  await page.goto(`profile?lng=${lng}`);
  await page.locator('.profile-view-toggle-row button').filter({ hasText: tableLabel }).click();
  await page.locator('.profile-boards-table').first().waitFor();
}

for (const viewport of VIEWPORTS) {
  test.describe(`at ${viewport.width} px`, () => {
    test.use({ viewport });

    test('Play shows the whole of each Spanish pattern detail', async ({ page }) => {
      await page.goto('play?lng=es');
      await expect(page.getByRole('link', { name: 'Juego de la Vida de Conway' })).toBeVisible();

      expect(await findOverflowingText(page, '.play-about-meta-item > :last-child')).toStrictEqual(
        [],
      );
    });

    test('Profile keeps Spanish board names in their column, under distinct headers', async ({
      page,
    }) => {
      await openProfileTable(page, 'es', 'Tabla');
      await expect(page.getByText('Calentamiento Planeador').first()).toBeVisible();

      expect
        .soft(await findOverflowingText(page, '.profile-table-board-cell > span'))
        .toStrictEqual([]);
      const headers = await page
        .locator('.profile-boards-table')
        .first()
        .locator('th')
        .allInnerTexts();
      expect(headers.filter((header, index) => headers.indexOf(header) !== index)).toStrictEqual(
        [],
      );
    });

    test('Profile keeps long one-word board names in their column in English', async ({ page }) => {
      await page.addInitScript(() => {
        const openedAt = Date.now();
        const titles = ['Calentamiento', 'Supercalifragilisticoespialidoso'];
        localStorage.setItem(
          'gol.storage.recentBoards',
          JSON.stringify(
            titles.map((title, index) => ({
              hash: 'e30=',
              boardId: `long-word-${index}`,
              title,
              openedAt: openedAt - index,
            })),
          ),
        );
      });
      await openProfileTable(page, 'en', 'Table');
      await expect(page.getByText('Calentamiento', { exact: true }).first()).toBeVisible();
      await expect(
        page.getByText('Supercalifragilisticoespialidoso', { exact: true }).first(),
      ).toBeVisible();

      expect(await findOverflowingText(page, '.profile-table-board-cell > span')).toStrictEqual([]);
    });
  });
}
