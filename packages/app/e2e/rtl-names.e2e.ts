// Checks that the names people give themselves and their boards keep their own order in
// right-to-left text (#327). In en-Arab, a name or title that starts or ends with a symbol, such as
// `#1 fan` or `5 MB!`, reads as typed in Play's header and about panel, in Profile's cards and
// table and in the Settings storage preview, and the document title isolates the board's name.
// Runs with `npx nx run @game-of-life/app:pseudo-locale`.
import { expect, test, type Locator, type Page } from '@playwright/test';

const USER = '#1 fan';
const FORK = '5 MB!';
const PARENT = '#C084FC';
const MINE = '#2 glider!';

/** Returns the Base64 hash of a board with live cells at `cells`, as the app encodes grids. */
function boardHash(cells: string[]): string {
  return btoa(JSON.stringify(Object.fromEntries(cells.map((cell) => [cell, '#22c55e']))));
}

// Shapes that aren't in the pattern library, so Profile lists the boards as the user's own.
const FORK_HASH = boardHash(['0,0', '4,4']);
const MINE_HASH = boardHash(['0,0', '5,5']);
const PARENT_HASH = boardHash(['0,0', '6,6']);

/** The browser storage the tests start from: the profile's name, two saved boards and a fork. */
const STORAGE: Record<string, unknown> = {
  'gol.storage.profileUser': { name: USER },
  'gol.storage.savedBoards': [
    { hash: FORK_HASH, boardId: 'fork-1', title: FORK, updatedAt: 1_798_000_000_000 },
    { hash: MINE_HASH, boardId: 'mine-1', title: MINE, updatedAt: 1_798_000_000_000 },
  ],
  'gol.storage.savedTemplateNames': { 'fork-1': FORK, 'mine-1': MINE },
  'gol.storage.forkOrigins': [
    {
      hash: 'fork-1',
      parentHash: PARENT_HASH,
      parentTitle: PARENT,
      parentSource: 'user',
      forkerName: USER,
      createdAt: 1_798_000_000_000,
    },
  ],
};

/**
 * Returns the characters of the first `value` in `element` in the order they're drawn, left to
 * right and top to bottom, without spaces and invisible marks. A value that keeps its order reads
 * as typed: `#1fan` for `#1 fan`, where right-to-left text that doesn't isolate it draws `fan#1`.
 */
async function drawnOrder(element: Locator, value: string): Promise<string> {
  return element.evaluate((node, typed) => {
    const skipped = /[\s\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069\u{E007B}\u{E007D}]/u;
    const characters: { text: Text; offset: number; length: number; character: string }[] = [];
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (
      let text = walker.nextNode() as Text | null;
      text;
      text = walker.nextNode() as Text | null
    ) {
      for (let offset = 0; offset < text.data.length;) {
        const character = String.fromCodePoint(text.data.codePointAt(offset) ?? 0);
        if (!skipped.test(character)) {
          characters.push({ text, offset, length: character.length, character });
        }
        offset += character.length;
      }
    }
    const wanted = typed.replace(/\s/g, '');
    const start = characters
      .map(({ character }) => character)
      .join('')
      .indexOf(wanted);
    if (start < 0) return `not found in "${node.textContent}"`;
    return characters
      .slice(start, start + wanted.length)
      .map(({ text, offset, length, character }) => {
        const range = document.createRange();
        range.setStart(text, offset);
        range.setEnd(text, offset + length);
        const { top, left } = range.getBoundingClientRect();
        return { top: Math.round(top), left, character };
      })
      .sort((first, second) => first.top - second.top || first.left - second.left)
      .map(({ character }) => character)
      .join('');
  }, value);
}

/** Checks, without stopping the test, that `value` reads as typed in `element`. */
async function expectInOrder(element: Locator, value: string, where: string): Promise<void> {
  expect
    .soft(await drawnOrder(element.first(), value), `${value} in ${where}`)
    .toBe(value.replace(/\s/g, ''));
}

/** Opens `route` in en-Arab and waits for `ready`. */
async function open(page: Page, route: string, ready: string): Promise<void> {
  await page.goto(`${route}${route.includes('?') ? '&' : '?'}lng=en-Arab`);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.locator(ready).first().waitFor();
}

test.use({ viewport: { width: 1280, height: 800 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) {
      localStorage.setItem(key, JSON.stringify(value));
    }
  }, STORAGE);
});

test('Play keeps board and user names in order in en-Arab', async ({ page }) => {
  await open(page, `play?pattern=${encodeURIComponent(FORK_HASH)}&board=fork-1`, '.Grid');

  const header = page.locator('.playground-header');
  await expectInOrder(header.locator('.playground-header-title-text'), FORK, 'the header title');
  await expectInOrder(header.locator('.playground-header-meta-badge'), PARENT, 'the fork badge');

  const about = page.locator('.play-about-content');
  const description = about.locator('.play-about-description');
  await expectInOrder(description, USER, 'the about description');
  await expectInOrder(description, PARENT, 'the about description');
  const links = about.locator('.play-about-meta-value-link');
  await expectInOrder(links.filter({ hasText: USER }), USER, 'the Author link');
  await expectInOrder(links.filter({ hasText: PARENT }), PARENT, 'the Forked from link');

  await expect
    .poll(() => page.evaluate(() => document.title), { message: 'the document title' })
    .toContain(`\u2068${FORK}\u2069`);
});

test('Profile keeps board and user names in order in en-Arab', async ({ page }) => {
  await open(page, 'profile', '.profile-board-card');

  const name = page.locator('.profile-identity-name');
  await expectInOrder(name, USER, 'the profile name');
  await expect.soft(name.locator('bdi')).toHaveAttribute('translate', 'no');
  const cards = page.locator('.profile-board-card');
  const mine = cards.filter({ hasText: MINE });
  await expectInOrder(mine.locator('.profile-card-board-title-link'), MINE, "a board's title");
  await expectInOrder(mine.locator('.profile-board-owner-line'), USER, "a board's owner line");
  const fork = cards.filter({ hasText: FORK });
  await expectInOrder(fork.locator('.profile-card-board-title-link'), FORK, "a fork's title");
  await expectInOrder(fork.locator('.profile-board-owner-line'), PARENT, "a fork's origin line");

  await page.locator('.profile-view-toggle-row button').nth(1).click();
  const rows = page.locator('.profile-boards-table tbody tr');
  await rows.first().waitFor();
  await expectInOrder(rows.filter({ hasText: MINE }).locator('td').first(), MINE, 'a table row');
  const forkRow = rows.filter({ hasText: FORK });
  await expectInOrder(forkRow.locator('td').first(), FORK, "a fork's table row");
  await expectInOrder(forkRow.locator('td').nth(2), PARENT, "a fork's table details");
});

test('Settings shows the stored names in order in en-Arab', async ({ page }) => {
  await open(page, 'settings', '.settings-storage-json');

  const json = page.locator('.settings-storage-json');
  await expect.soft(json).toHaveCSS('direction', 'ltr');
  await expectInOrder(json, FORK, 'the storage preview');
  await expectInOrder(json, USER, 'the storage preview');
});
