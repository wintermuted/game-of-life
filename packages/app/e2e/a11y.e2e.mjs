// Checks every page reachable without signing in against WCAG 2.2 AA with axe, in
// light and dark themes, and checks that the play page's board works from the keyboard.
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

const configFile = path.resolve(import.meta.dirname, '../vite.config.mts');

// Routes are relative to the Vite base path. The static build has no sign-in, so the
// account routes show their signed-out state.
const PAGES = [
  { name: 'landing', route: '' },
  { name: 'play start', route: 'play/select' },
  { name: 'play board', route: 'play' },
  { name: 'play board in edit mode', route: 'play?mode=edit' },
  { name: 'explore', route: 'explore' },
  { name: 'about', route: 'about' },
  { name: 'profile', route: 'profile' },
  { name: 'settings', route: 'settings' },
  { name: 'account', route: 'account' },
  { name: 'my boards', route: 'account/boards' },
  { name: 'sign out', route: 'sign-out' },
];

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
