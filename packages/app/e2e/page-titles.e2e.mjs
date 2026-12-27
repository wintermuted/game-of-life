// Checks that every page has its own title in the active language (WCAG 2.4.2 Page Titled),
// and that the title follows client-side navigation and a language change.
// Runs against the production build with the page checks: `npx nx run @game-of-life/app:a11y`.
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { launchBrowser, startPreview } from '../../../tools/a11y/pages.mjs';
import { PAGES } from './routes.mjs';

const configFile = path.resolve(import.meta.dirname, '../vite.config.mts');

// The English title of each page in PAGES, by route, or a function that reads it from the
// page. The board editor names a new board after its creator and today's date. A board's name is
// isolated (U+2068 and U+2069), so it keeps its own order in right-to-left titles.
const isolate = (name) => `\u2068${name}\u2069`;
const TITLES = {
  '': 'Game of Life | Draw, change the rules and share',
  'play/select': 'Start a New Game | Game of Life',
  play: `${isolate('R-Pentomino')} | Play | Game of Life`,
  'play?pattern=e30%3D&mode=edit': async (page) =>
    `${isolate(await page.locator('.playground-header-title-text').textContent())} | Edit | Game of Life`,
  explore: 'Explore Patterns | Game of Life',
  about: "About Conway's Game of Life | Game of Life",
  profile: 'Profile | Game of Life',
  settings: 'Settings | Game of Life',
  account: 'Account | Game of Life',
  'account/boards': 'My boards | Game of Life',
  'sign-out': 'Sign Out | Game of Life',
};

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

async function withPage(route, check) {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await page.goto(new URL(route, server.url).href, { waitUntil: 'networkidle' });
    await page.locator('main').waitFor();
    await check(page);
  } finally {
    await context.close();
  }
}

// Waits up to five seconds for the page's title to be `expected`, then checks it.
async function expectTitle(page, expected) {
  await page
    .waitForFunction((title) => document.title === title, expected, { timeout: 5000 })
    .catch(() => {});
  assert.equal(await page.title(), expected);
}

// Picks Spanish in the footer's language menu and waits for the page to switch.
async function switchToSpanish(page) {
  await page.getByRole('button', { name: 'Change language: English' }).click();
  await page.getByRole('option', { name: 'Español' }).click();
  await page.getByRole('button', { name: 'Cambiar idioma: Español' }).waitFor();
}

describe('page titles', () => {
  for (const { name, route } of PAGES) {
    test(`${name} has its own title`, () =>
      withPage(route, async (page) => {
        const title = TITLES[route];
        assert.ok(title, `Add the ${name} page's title to TITLES`);
        await expectTitle(page, typeof title === 'function' ? await title(page) : title);
      }));
  }

  test('a path with no page says so in its title', () =>
    withPage('no-such-page', (page) => expectTitle(page, 'Page not found | Game of Life')));

  test("the board editor's title names its board, in the chosen language", () =>
    withPage('play?pattern=e30%3D&mode=edit', async (page) => {
      const board = page.locator('.playground-header-title-text');
      await expectTitle(page, `${isolate(await board.textContent())} | Edit | Game of Life`);
      await switchToSpanish(page);
      await expectTitle(page, `${isolate(await board.textContent())} | Editar | Juego de la Vida`);
    }));

  test('the title follows client-side navigation and a language change', () =>
    withPage('play', async (page) => {
      await expectTitle(page, TITLES.play);
      await page
        .getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('link', { name: 'About' })
        .click();
      await expectTitle(page, TITLES.about);
      await switchToSpanish(page);
      const heading = page.locator('main').getByRole('heading', { level: 1 });
      await expectTitle(page, `${await heading.textContent()} | Juego de la Vida`);
    }));
});
