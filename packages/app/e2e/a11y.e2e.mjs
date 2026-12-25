// Checks every page reachable without signing in against WCAG 2.2 AA with axe, in
// light and dark themes, and checks that the play page's board and the keyboard
// shortcuts dialog work from the keyboard.
// Runs against the production build: `npx nx run @game-of-life/app:a11y`.
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import {
  THEMES,
  expectNoViolations,
  launchBrowser,
  startPreview,
} from '../../../tools/a11y/pages.mjs';
import { PAGES } from './routes.mjs';

const configFile = path.resolve(import.meta.dirname, '../vite.config.mts');

let server;
let browser;

before(async () => {
  server = await startPreview(configFile);
  browser = await launchBrowser();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openPage(route, theme = 'light') {
  const context = await browser.newContext({ colorScheme: theme, reducedMotion: 'reduce' });
  await context.addInitScript((mode) => localStorage.setItem('themeMode', mode), theme);
  const page = await context.newPage();
  await page.goto(new URL(route, server.url).href, { waitUntil: 'networkidle' });
  await page.locator('main').waitFor();
  return page;
}

async function withPage(route, theme, check) {
  const page = await openPage(route, theme);
  try {
    await check(page);
  } finally {
    await page.context().close();
  }
}

for (const theme of THEMES) {
  describe(`pages in the ${theme} theme`, () => {
    for (const { name, route } of PAGES) {
      test(`${name} has no WCAG 2.2 AA violations`, () =>
        withPage(route, theme, (page) => expectNoViolations(page)));
    }

    test('keyboard shortcuts dialog has no WCAG 2.2 AA violations', () =>
      withPage('play', theme, async (page) => {
        await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
        await page.getByRole('dialog', { name: 'Keyboard shortcuts' }).waitFor();
        await expectNoViolations(page);
      }));

    test('explore table view has no WCAG 2.2 AA violations', () =>
      withPage('explore', theme, async (page) => {
        await page.getByRole('button', { name: 'Table', exact: true }).click();
        await page.getByRole('table').waitFor();
        await expectNoViolations(page);
      }));
  });
}

// Presses Tab until the focused element's `aria-label` and `title` match `isTarget`, or fails
// after `limit` presses.
async function tabTo(page, description, isTarget, limit = 150) {
  for (let presses = 0; presses < limit; presses++) {
    await page.keyboard.press('Tab');
    const { label, title } = await page.evaluate(() => ({
      label: document.activeElement?.getAttribute('aria-label') ?? '',
      title: document.activeElement?.getAttribute('title') ?? '',
    }));
    if (isTarget({ label, title })) return;
  }
  assert.fail(`Tab did not reach ${description} within ${limit} presses`);
}

// Polls `read` until `check` passes, or fails with `message` after `timeout` milliseconds.
async function waitUntil(read, check, message, timeout = 5000) {
  const deadline = Date.now() + timeout;
  let value;
  while (Date.now() < deadline) {
    value = await read();
    if (check(value)) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(`${message} (last value: ${value})`);
}

describe('menu keyboard use', () => {
  test('closes the explore sort menu when Tab leaves it, and on Escape back to its button', () =>
    withPage('explore', 'light', async (page) => {
      const menu = page.locator('details.explore-sort-menu');
      const button = page.locator('summary.explore-sort-menu-trigger');
      const isOpen = () => menu.evaluate((element) => element.open);
      const hasFocusInside = () =>
        menu.evaluate((element) => element.contains(document.activeElement));

      await button.focus();
      await page.keyboard.press('Enter');
      await waitUntil(isOpen, Boolean, 'Enter opens the sort menu');
      for (let presses = 0; presses < 30 && (await hasFocusInside()); presses++) {
        await page.keyboard.press('Tab');
      }
      assert.equal(await hasFocusInside(), false, 'Tab did not leave the sort menu');
      assert.equal(await isOpen(), false, 'The sort menu stayed open after Tab left it');

      await button.focus();
      await page.keyboard.press('Enter');
      await waitUntil(isOpen, Boolean, 'Enter reopens the sort menu');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Escape');
      await waitUntil(isOpen, (open) => !open, 'Escape closes the sort menu');
      assert.equal(
        await button.evaluate((element) => element === document.activeElement),
        true,
        'Escape did not return focus to the sort menu button',
      );
    }));
});

const CENTER_READOUT = '.grid-overlay-readout-coordinates >> nth=0';
const ZOOM_READOUT = '.grid-overlay-minimap-zoom-value';

describe('play board keyboard use', () => {
  test('pans, zooms and recenters the board with its keyboard shortcuts', () =>
    withPage('play', 'light', async (page) => {
      const center = () => page.locator(CENTER_READOUT).textContent();
      const zoom = () => page.locator(ZOOM_READOUT).textContent();
      await page.locator(CENTER_READOUT).waitFor();
      const startCenter = await center();
      const startZoom = await zoom();

      await page.keyboard.press('d');
      await page.keyboard.press('w');
      await waitUntil(center, (text) => text !== startCenter, 'D and W pan the board');
      await page.keyboard.press('r');
      await waitUntil(center, (text) => text === startCenter, 'R recenters the board');

      await page.keyboard.press('e');
      await waitUntil(zoom, (text) => text !== startZoom, 'E zooms in');
      await page.keyboard.press('q');
      await waitUntil(zoom, (text) => text === startZoom, 'Q zooms back out');
    }));

  test('starts and pauses the simulation with Tab and Enter', () =>
    withPage('play', 'light', async (page) => {
      const focusedLabel = () =>
        page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
      await tabTo(page, 'the Start button', ({ label }) => label === 'Start');
      await page.keyboard.press('Enter');
      await waitUntil(focusedLabel, (label) => label === 'Pause', 'Enter starts the simulation');
      await page.keyboard.press('Enter');
      await waitUntil(focusedLabel, (label) => label === 'Start', 'Enter pauses it again');
    }));

  test('pans and recenters the board with its on-screen buttons', () =>
    withPage('play', 'light', async (page) => {
      const center = () => page.locator(CENTER_READOUT).textContent();
      await page.locator(CENTER_READOUT).waitFor();
      const startCenter = await center();
      await tabTo(page, 'the Pan right button', ({ label }) => label === 'Pan right');
      await page.keyboard.press('Enter');
      await waitUntil(center, (text) => text !== startCenter, 'Pan right moves the board');
      await tabTo(page, 'the Center view button', ({ label }) => label === 'Center view');
      await page.keyboard.press('Enter');
      await waitUntil(center, (text) => text === startCenter, 'Center view recenters it');
    }));

  test('moves focus past the board to the footer without a keyboard trap', () =>
    withPage('play', 'light', (page) =>
      tabTo(page, 'the footer theme toggle', ({ title }) => title === 'Toggle dark mode'),
    ));

  test('paints, stamps and opens the insert dialog from the board cursor', () =>
    withPage('play?pattern=e30%3D&mode=edit', 'light', async (page) => {
      const board = page.getByRole('application', { name: 'Game board' });
      const description = () =>
        board.evaluate((element) =>
          (element.getAttribute('aria-describedby') ?? '')
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' '),
        );
      const liveCells = async () => Number(/(\d+) live cell/.exec(await description())?.[1]);
      await tabTo(page, 'the board', ({ label }) => label === 'Game board');
      await waitUntil(
        description,
        (text) => text.includes('Cursor at (0, 0), empty cell.'),
        'Focusing the board shows the cursor',
      );

      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await waitUntil(
        description,
        (text) => text.includes('1 live cell.') && text.includes('Cursor at (1, 0), live cell.'),
        'Enter paints the cell under the cursor',
      );
      await page
        .locator('[role="status"]', { hasText: 'Cursor at (1, 0), live cell.' })
        .waitFor({ state: 'attached' });

      await page.locator('summary[aria-label="Stamp pattern"]').focus();
      await page.keyboard.press('Enter');
      await page.getByRole('searchbox', { name: 'Search patterns' }).focus();
      await page.keyboard.type('Glider');
      await page
        .getByRole('menuitem', { name: /^Glider/ })
        .first()
        .focus();
      await page.keyboard.press('Enter');
      await board.focus();
      await page.keyboard.press('Enter');
      await waitUntil(liveCells, (count) => count > 1, 'Enter stamps the pattern at the cursor');

      await page.keyboard.press('Shift+F10');
      await page.getByRole('dialog', { name: 'Insert System Pattern' }).waitFor();
    }));

  test('keeps board shortcuts from acting behind the keyboard shortcuts dialog', () =>
    withPage('play', 'light', async (page) => {
      const center = () => page.locator(CENTER_READOUT).textContent();
      await page.locator(CENTER_READOUT).waitFor();
      const startCenter = await center();
      await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
      const region = page.getByRole('region', { name: 'Keyboard shortcuts' });
      await waitUntil(
        () => region.evaluate((element) => element === document.activeElement),
        Boolean,
        'Opening the dialog focuses its scrollable list',
      );
      const canScroll = await region.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      );

      await page.keyboard.press('Space');
      await page.keyboard.press('d');
      if (canScroll) {
        await waitUntil(
          () => region.evaluate((element) => element.scrollTop),
          (top) => top > 0,
          'Space scrolls the shortcut list',
        );
      } else {
        await page.waitForTimeout(300);
      }
      assert.equal(await page.locator('[aria-label="Pause"]').count(), 0, 'Space ran the board');
      assert.equal(await center(), startCenter, 'D panned the board behind the dialog');
    }));
});

describe('dialog keyboard use', () => {
  test('keeps Tab inside the keyboard shortcuts dialog and closes it with Escape', () =>
    withPage('play', 'light', async (page) => {
      const hasFocus = (locator) =>
        locator.evaluate((element) => element === document.activeElement);
      const footer = page.locator('footer.global-footer');
      const opener = page.getByRole('button', { name: 'Keyboard shortcuts' });
      await opener.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
      const list = dialog.getByRole('region', { name: 'Keyboard shortcuts' });
      const close = dialog.getByRole('button', { name: 'Close' });
      await waitUntil(
        () => hasFocus(list),
        Boolean,
        'Opening the dialog focuses its shortcut list',
      );
      assert.notEqual(
        await footer.getAttribute('inert'),
        null,
        'The footer behind the dialog is not inert',
      );

      for (const [key, target, name] of [
        ['Tab', close, 'Close'],
        ['Tab', list, 'the shortcut list'],
        ['Shift+Tab', close, 'Close'],
        ['Shift+Tab', list, 'the shortcut list'],
      ]) {
        await page.keyboard.press(key);
        assert.ok(await hasFocus(target), `${key} didn't move focus to ${name}`);
      }

      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
      assert.ok(await hasFocus(opener), 'Closing the dialog did not return focus to its opener');
      assert.equal(await footer.getAttribute('inert'), null, 'The footer stayed inert');
    }));
});
