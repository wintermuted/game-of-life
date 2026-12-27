// Checks that the names people give themselves and their boards keep their own order in
// right-to-left text (#327, #329). In en-Arab, a name or title that starts or ends with a symbol,
// such as `#1 fan` or `5 MB!`, reads as typed in Play's header, about panel, dialogs and toasts, in
// Profile's cards and table, in Explore's cards, table, author filter and toasts, in the stamp menu,
// in a signed-in account's boards and in the Settings storage preview, and the document title
// isolates the board's name.
// Runs with `npx nx run @game-of-life/app:pseudo-locale`.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { SIGNED_IN_URL, signIn } from './signedIn';

const USER = '#1 fan';
const FORK = '5 MB!';
const PARENT = '#C084FC';
const MINE = '#2 glider!';
const PAL = '#3 pal';
const COPY = '#4 copy!';
const SAVED = '#5 saved!';
const CREATED = 1_798_000_000_000;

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

/** Sets more keys in the browser storage pages start from, replacing those in STORAGE. */
async function seed(page: Page, entries: Record<string, unknown>): Promise<void> {
  await page.addInitScript((added) => {
    for (const [key, value] of Object.entries(added)) {
      localStorage.setItem(key, JSON.stringify(value));
    }
  }, entries);
}

/**
 * Keeps toasts open. A toast hides itself after three seconds, sooner than a check may finish, so
 * the page drops timers of three seconds or more, as the toast state in routes.mjs does.
 */
async function keepToasts(page: Page): Promise<void> {
  await page.evaluate(() => {
    const setTimeout = window.setTimeout;
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) =>
      (delay ?? 0) >= 3000 ? 0 : setTimeout(handler, delay, ...args)) as typeof window.setTimeout;
  });
}

/**
 * Replaces `from` with `to` in the text of `element`, keeping any marks the app put around it. The
 * stamp menu and the author filter list only the library's names, none of which start or end with
 * a symbol, so their checks give one of those names such a name.
 */
async function rename(element: Locator, from: string, to: string): Promise<void> {
  await expect(element).toBeVisible();
  await element.evaluate(
    (node, [name, user]) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      for (
        let text = walker.nextNode() as Text | null;
        text;
        text = walker.nextNode() as Text | null
      ) {
        text.data = text.data.replace(name, user);
      }
    },
    [from, to],
  );
}

/** Clicks `button` and returns the toast once it shows a message other than the one before. */
async function toastAfter(page: Page, button: Locator): Promise<Locator> {
  const toast = page.locator('.wm-toast-visible');
  const before = (await toast.count()) > 0 ? await toast.textContent() : null;
  await button.click();
  await expect(toast).toBeVisible();
  if (before !== null) await expect(toast).not.toHaveText(before);
  return toast;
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

test('Play keeps names in order in its fork list, dialogs and toasts in en-Arab', async ({
  page,
}) => {
  await seed(page, {
    'gol.storage.favoriteBoards': [
      { hash: 'fork-1', title: FORK, favoritedAt: CREATED, actorName: USER },
    ],
    'gol.storage.forkOrigins': [
      ...(STORAGE['gol.storage.forkOrigins'] as object[]),
      {
        hash: 'fork-2',
        parentHash: 'fork-1',
        parentTitle: FORK,
        parentSource: 'user',
        forkerName: PAL,
        forkedPatternTitle: COPY,
        createdAt: CREATED,
      },
    ],
  });
  await open(
    page,
    `play?pattern=${encodeURIComponent(FORK_HASH)}&board=fork-1`,
    '.play-about-fork-link',
  );

  const forkLink = page.locator('.play-about-fork-link');
  await expectInOrder(forkLink, COPY, "the about panel's forks");
  await expectInOrder(forkLink, PAL, "the about panel's forks");

  await page.locator('.play-about-forks-count').click();
  const dialog = page.getByRole('dialog');
  await expectInOrder(dialog.locator('.wm-modal-title'), FORK, 'the forks dialog title');
  await expectInOrder(dialog.locator('.play-forks-list-pattern-name'), COPY, 'the forks dialog');
  await expectInOrder(dialog.locator('.play-forks-list-pattern-meta'), PAL, 'the forks dialog');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await keepToasts(page);
  const star = page.locator('.playground-header-actions button[aria-pressed]');
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await star.click();
  await expectInOrder(dialog.locator('.wm-modal-body'), FORK, 'the remove-star dialog');
  const unfavorited = await toastAfter(page, dialog.locator('.btn-danger'));
  await expectInOrder(unfavorited, FORK, 'the unfavorited toast');
  await expectInOrder(await toastAfter(page, star), FORK, 'the favorited toast');
});

test('Explore keeps board and user names in order in en-Arab', async ({ page }) => {
  const system = '.explore-card-title-link[href*="catalog="]';
  await open(page, 'explore', system);
  const authors = page.locator('.wm-checkbox-filter-name');
  await rename(authors.filter({ hasText: 'Anika Shah' }), 'Anika Shah', USER);
  await expectInOrder(authors.filter({ hasText: USER }), USER, 'the author filter');
  const href = await page.locator(system).first().getAttribute('href');
  await seed(page, {
    'gol.storage.forkOrigins': [
      {
        hash: 'fork-3',
        parentHash: new URL(href ?? '', page.url()).searchParams.get('pattern'),
        parentTitle: PARENT,
        parentSource: 'system',
        forkerName: USER,
        forkedPatternTitle: FORK,
        createdAt: CREATED,
      },
    ],
  });

  await open(page, 'explore?forked=1', '.explore-pattern-card');
  const card = page.locator('.explore-pattern-card').filter({ hasText: FORK });
  await expectInOrder(card.locator('h3'), FORK, "a card's title");
  await expectInOrder(card.locator('.pattern-source-badge-content'), USER, "a card's author");

  await keepToasts(page);
  const favorited = await toastAfter(page, card.locator('.explore-favorite-btn'));
  await expectInOrder(favorited, FORK, 'the favorited toast');
  const fork = card.locator('.explore-action-btn').first();
  await expectInOrder(await toastAfter(page, fork), FORK, 'the forked toast');

  await open(page, 'explore?forked=1&groupBy=author&view=table', '.explore-patterns-table');
  const heading = page.locator('.profile-section-heading-row h2').filter({ hasText: USER });
  await expectInOrder(heading, USER, "an author's group heading");
  const cell = page.locator('.explore-table-pattern-cell').filter({ hasText: FORK });
  await expectInOrder(cell, FORK, 'a table row');
});

test('the stamp menu keeps pattern names in order in en-Arab', async ({ page }) => {
  await open(page, 'play?pattern=e30%3D&mode=edit', '.grid-controls-stamp-menu-trigger');
  await page.locator('.grid-controls-stamp-menu-trigger').click();
  const name = page.locator('.grid-controls-stamp-menu-item-meta > span:first-child').first();
  await rename(name, (await name.textContent()) ?? '', USER);
  await expectInOrder(name, USER, 'a stamp menu item');
});

test.describe('on the development server with hosted sign-in', () => {
  test.use({ baseURL: SIGNED_IN_URL });
  test.beforeEach(({ page }) => signIn(page, USER, SAVED));

  test("Play keeps names in order in the account's board summary in en-Arab", async ({ page }) => {
    await open(page, 'play?pattern=e30%3D&mode=edit', '.Grid');
    const account = page.locator('section').filter({ has: page.locator('.wm-input-label') });
    await account.locator('p + button').first().click();
    const summary = account.locator('li').first();
    await expectInOrder(summary, SAVED, 'the board summary');

    await summary.locator('.btn-danger').click();
    const warning = account.getByRole('group').locator('p');
    await expectInOrder(warning, SAVED, 'the delete warning');
    await expectInOrder(warning, USER, "the delete warning's account");

    await summary.locator('.btn-secondary-neutral').click();
    await account.getByRole('group').locator('.btn-primary').click();
    await expectInOrder(account.locator('h1'), SAVED, "the loaded board's title");
  });

  test('My boards keeps board titles in order in en-Arab', async ({ page }) => {
    await open(page, 'account/boards', '.profile-boards-table tbody tr');
    const row = page.locator('.profile-boards-table tbody tr').first();
    await expectInOrder(row.locator('td').first(), SAVED, 'a table row');
  });

  test('the stars dialog keeps board and user names in order in en-Arab', async ({ page }) => {
    // Nothing in the app opens the stars dialog yet, so make the about panel's forks count open it.
    // The development server sends each module on its own, so the page can get an edited copy.
    await page.route('**/playground/PlaygroundInfoPanel.tsx*', async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      const edited = body.replace(
        `setActivePopularityModal("forks")`,
        `setActivePopularityModal("stars")`,
      );
      expect(edited, 'the forks count opens the forks dialog').not.toBe(body);
      await route.fulfill({ response, body: edited });
    });
    await seed(page, {
      'gol.storage.favoriteBoards': [
        { hash: 'fork-1', title: FORK, favoritedAt: CREATED, actorName: PAL },
      ],
    });
    await open(
      page,
      `play?pattern=${encodeURIComponent(FORK_HASH)}&board=fork-1`,
      '.play-about-forks-count',
    );
    await page.locator('.play-about-forks-count').click();
    const dialog = page.getByRole('dialog');
    await expectInOrder(dialog.locator('.wm-modal-title'), FORK, 'the stars dialog title');
    await expectInOrder(dialog.locator('.play-popularity-list li'), PAL, 'the stars dialog');
  });
});
