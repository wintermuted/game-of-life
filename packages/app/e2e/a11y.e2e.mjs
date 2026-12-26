// Checks every page reachable without signing in against WCAG 2.2 AA with axe, in
// light and dark themes, with the menus, dialogs and other states people open on them
// on a desktop and a phone. Also checks that the play page's board and the keyboard
// shortcuts dialog work from the keyboard, and that About and the play page scroll to
// their end in a small window and on a phone.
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
import { PAGES, SCREENS, STATES } from './routes.mjs';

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

// Opens a route in a new browser context. `options` adds context options, such as a phone's
// viewport.
async function openPage(route, theme = 'light', options = {}) {
  const context = await browser.newContext({
    ...options,
    colorScheme: theme,
    reducedMotion: 'reduce',
  });
  await context.addInitScript((mode) => localStorage.setItem('themeMode', mode), theme);
  const page = await context.newPage();
  await page.goto(new URL(route, server.url).href, { waitUntil: 'networkidle' });
  await page.locator('main').waitFor();
  return page;
}

async function withPage(route, theme, check, options) {
  const page = await openPage(route, theme, options);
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
        // axe can't measure text over the board's canvas, so check that no cell can show through.
        const background = await page
          .locator('.wm-modal-panel')
          .evaluate((panel) => getComputedStyle(panel).backgroundColor);
        assert.match(background, /^rgb\(/, `The dialog's panel is see-through: ${background}`);
      }));

    test('keyboard shortcuts dialog over About has no WCAG 2.2 AA violations', () =>
      withPage('about', theme, async (page) => {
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

    for (const screen of SCREENS) {
      for (const { name, route, open } of STATES) {
        test(`${name} on a ${screen.name} has no WCAG 2.2 AA violations`, () =>
          withPage(
            route,
            theme,
            async (page) => {
              await open(page);
              await expectNoViolations(page);
            },
            screen.options,
          ));
      }
    }
  });
}

// Marks the lowest visible text in `main` that isn't inside an inner scrolling area or cut off by
// an ancestor, such as screen-reader-only text, and returns it with how far its bottom is below
// the window.
function markLowestText(page) {
  return page.evaluate(() => {
    const main = document.querySelector('main');
    const scrolls = (element) =>
      /(auto|scroll)/.test(getComputedStyle(element).overflowY) &&
      element.scrollHeight > element.clientHeight + 1;
    const clips = (element, rect) =>
      /(hidden|clip)/.test(getComputedStyle(element).overflowY) &&
      rect.bottom > element.getBoundingClientRect().bottom + 1;
    let lowest;
    let lowestBottom = -Infinity;
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const element = walker.currentNode.parentElement;
      if (!walker.currentNode.textContent.trim()) continue;
      if (!element.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      const rect = range.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1 || rect.bottom <= lowestBottom) continue;
      let hidden = false;
      for (let a = element; a && a !== main && !hidden; a = a.parentElement) {
        hidden = scrolls(a) || clips(a, rect);
      }
      if (hidden) continue;
      lowest = element;
      lowestBottom = rect.bottom;
    }
    lowest.setAttribute('data-lowest-text', '');
    return { text: lowest.textContent.trim(), below: lowestBottom - window.innerHeight };
  });
}

// Swipes up once, from 80% to 30% of the way down the window.
async function swipeUp(page) {
  const cdp = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize();
  const x = Math.round(width / 2);
  const from = Math.round(height * 0.8);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] });
  for (let y = from - 20; y >= height * 0.3; y -= 20) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

describe('page scrolling', () => {
  const sizes = [
    {
      name: '320 × 256, a 1280 × 1024 window at 400%',
      options: { viewport: { width: 320, height: 256 } },
      scroll: async (page) => {
        await page.mouse.move(160, 128);
        await page.mouse.wheel(0, 300);
      },
    },
    {
      name: 'a phone',
      options: {
        viewport: { width: 412, height: 915 },
        deviceScaleFactor: 2.625,
        isMobile: true,
        hasTouch: true,
      },
      scroll: swipeUp,
    },
  ];
  for (const { name, options, scroll } of sizes) {
    for (const route of ['about', 'play']) {
      test(`scrolls ${route} to its last text at ${name}`, async () => {
        const context = await browser.newContext({ ...options, reducedMotion: 'reduce' });
        try {
          const page = await context.newPage();
          await page.goto(new URL(route, server.url).href, { waitUntil: 'networkidle' });
          await page.locator('main').waitFor();
          const { text, below } = await markLowestText(page);
          assert.ok(below > 0, `"${text}" already fits in the window`);
          let previous;
          let unchanged = 0;
          for (let step = 0; step < 40 && unchanged < 2; step++) {
            await scroll(page);
            await page.waitForTimeout(150);
            const offset = await page.evaluate(() => window.scrollY);
            unchanged = offset === previous ? unchanged + 1 : 0;
            previous = offset;
          }
          const shown = await page.locator('[data-lowest-text]').evaluate((element) => {
            const rect = element.getBoundingClientRect();
            const top = document.elementFromPoint(
              rect.left + Math.min(rect.width / 2, 8),
              rect.bottom - Math.min(rect.height / 2, 8),
            );
            return rect.bottom <= window.innerHeight && Boolean(top && element.contains(top));
          });
          assert.ok(shown, `Scrolling didn't bring "${text}" into view`);
        } finally {
          await context.close();
        }
      });
    }
  }

  test('shows each landing showcase control when it has focus at 320 × 256', async () => {
    const context = await browser.newContext({
      viewport: { width: 320, height: 256 },
      reducedMotion: 'reduce',
    });
    try {
      const page = await context.newPage();
      await page.goto(server.url, { waitUntil: 'networkidle' });
      await page.locator('main').waitFor();
      const controls = page.locator('.landing-showcase-controls :is(a, button)');
      assert.ok((await controls.count()) >= 4, 'Found no showcase controls');
      for (const control of await controls.all()) {
        await control.focus();
        const inView = await control.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const top = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          return (
            rect.top >= 0 &&
            rect.bottom <= window.innerHeight &&
            Boolean(top && element.contains(top))
          );
        });
        const name = (await control.getAttribute('aria-label')) ?? (await control.textContent());
        assert.ok(inView, `"${name}" isn't fully in view when it has focus`);
      }
      const counterInView = await page.locator('.landing-pattern-count').evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= window.innerHeight;
      });
      assert.ok(counterInView, "The pattern counter isn't in view beside Next");
    } finally {
      await context.close();
    }
  });
});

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
