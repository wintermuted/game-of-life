// Shared setup for the play board checks in board-overlays.e2e.mjs and board-tooltips.e2e.mjs: the
// board's routes, the languages and the narrowest screen they check, and a page with a saved board.
import path from 'node:path';
import { after, before } from 'node:test';
import { launchBrowser, startPreview } from '../../../tools/a11y/pages.mjs';

const configFile = path.resolve(import.meta.dirname, '../vite.config.mts');

// The hash of an empty board. The tests save it under a title, so the editor enables its rules lock.
export const SAVED_BOARD = 'e30=';

export const PLAY = { name: 'play mode', route: 'play' };
export const EDIT = {
  name: 'edit mode',
  route: `play?pattern=${encodeURIComponent(SAVED_BOARD)}&mode=edit`,
};

export const ENGLISH = { code: 'en', name: 'English' };
export const SPANISH = { code: 'es', name: 'Spanish' };

// The narrowest window the board has to work in, checked in both languages.
export const NARROW = {
  name: '320 × 740',
  options: { viewport: { width: 320, height: 740 } },
  languages: [ENGLISH, SPANISH],
};

// Starts the production build's preview and a browser before the file's tests, and stops them
// after. Returns withBoard, which opens `route` in `language` and `theme` with the saved board,
// waits for the board's minimap, centers the board in the window, and runs `check` with the page
// and the board.
export function setUpBoardPages() {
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

  return async function withBoard({ route, options, language = ENGLISH, theme = 'light' }, check) {
    const context = await browser.newContext({
      ...options,
      reducedMotion: 'reduce',
    });
    await context.addInitScript(
      ({ hash, mode }) => {
        localStorage.setItem('themeMode', mode);
        localStorage.setItem(
          'gol.storage.savedBoards',
          JSON.stringify([{ hash, title: 'Saved board' }]),
        );
        localStorage.setItem(
          'gol.storage.savedTemplateNames',
          JSON.stringify({ [hash]: 'Saved board' }),
        );
      },
      { hash: SAVED_BOARD, mode: theme },
    );
    try {
      const page = await context.newPage();
      const url = new URL(route, server.url);
      if (language !== ENGLISH) url.searchParams.set('lng', language.code);
      await page.goto(url.href, { waitUntil: 'networkidle' });
      const board = page.locator('.Grid');
      await board.locator('.grid-overlay-minimap').waitFor();
      await board.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await check(page, board);
    } finally {
      await context.close();
    }
  };
}
