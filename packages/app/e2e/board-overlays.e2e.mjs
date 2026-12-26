// Checks the play board's controls on small screens. At 320 × 740, in English and Spanish, and on
// a phone, no control in play or edit mode reaches past the board's edges or sits under another
// element, the draw color picker opens inside the board, and axe's target-size rule passes. The
// rule also runs on a saved board in edit mode on desktop, where the rules lock is enabled.
// Runs against the production build: `npx nx run @game-of-life/app:a11y`.
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { expectNoViolations, launchBrowser, startPreview } from '../../../tools/a11y/pages.mjs';

const configFile = path.resolve(import.meta.dirname, '../vite.config.mts');

// The hash of an empty board. The tests save it under a title, so the editor enables its rules lock.
const SAVED_BOARD = 'e30=';

const PLAY = { name: 'play mode', route: 'play' };
const EDIT = {
  name: 'edit mode',
  route: `play?pattern=${encodeURIComponent(SAVED_BOARD)}&mode=edit`,
};

const ENGLISH = { code: 'en', name: 'English' };
const SPANISH = { code: 'es', name: 'Spanish' };

const SCREENS = [
  {
    name: '320 × 740',
    options: { viewport: { width: 320, height: 740 } },
    languages: [ENGLISH, SPANISH],
  },
  {
    name: 'a 412 × 915 phone',
    options: {
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 2.625,
      isMobile: true,
      hasTouch: true,
    },
    languages: [ENGLISH],
  },
  // A laptop's window at 200% zoom is 768 to 1023 px wide, where Play stacks its side panels with
  // the board. There the board has to fill most of the window, too.
  {
    name: '768 × 432, a 1536 × 864 window at 200%',
    options: { viewport: { width: 768, height: 432 } },
    languages: [ENGLISH],
    fillsWindow: true,
  },
  {
    name: '800 × 450, a 1600 × 900 window at 200%',
    options: { viewport: { width: 800, height: 450 } },
    languages: [ENGLISH],
    fillsWindow: true,
  },
  {
    name: '1023 × 575, a 2046 × 1150 window at 200%',
    options: { viewport: { width: 1023, height: 575 } },
    languages: [ENGLISH],
    fillsWindow: true,
  },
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

// Opens `route` in `language` with the saved board, waits for the board's minimap, centers the
// board in the window, and runs `check` with the page and the board.
async function withBoard({ route, options, language = ENGLISH }, check) {
  const context = await browser.newContext({
    ...options,
    reducedMotion: 'reduce',
  });
  await context.addInitScript((hash) => {
    localStorage.setItem(
      'gol.storage.savedBoards',
      JSON.stringify([{ hash, title: 'Saved board' }]),
    );
    localStorage.setItem(
      'gol.storage.savedTemplateNames',
      JSON.stringify({ [hash]: 'Saved board' }),
    );
  }, SAVED_BOARD);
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
}

// Lists each visible control on the board that reaches past the board's edges, whose text runs
// past its own edges, or that another element covers at its start, middle or end.
function findHiddenControls(board) {
  return board.evaluate((grid) => {
    const describeElement = (element) =>
      element ? [element.localName, ...element.classList].join('.') : 'nothing';
    const edges = grid.getBoundingClientRect();
    const problems = [];
    for (const control of grid.querySelectorAll('button, summary, input')) {
      const rect = control.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (
        !control.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
        })
      )
        continue;
      const name = control.getAttribute('aria-label') || control.textContent.trim();
      if (
        rect.left < edges.left - 0.5 ||
        rect.top < edges.top - 0.5 ||
        rect.right > edges.right + 0.5 ||
        rect.bottom > edges.bottom + 0.5
      ) {
        problems.push(`${name} reaches past the board's edge`);
        continue;
      }
      const words = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
      for (let node = words.nextNode(); node; node = words.nextNode()) {
        if (!node.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const text = range.getBoundingClientRect();
        if (text.left < rect.left - 0.5 || text.right > rect.right + 0.5) {
          problems.push(`The text of ${name} runs past its edge`);
          break;
        }
      }
      const y = rect.top + rect.height / 2;
      const cover = [rect.left + 2, rect.left + rect.width / 2, rect.right - 2]
        .map((x) => document.elementFromPoint(x, y))
        .find((top) => !top || !(control.contains(top) || top.contains(control)));
      if (cover !== undefined) problems.push(`${describeElement(cover)} covers ${name}`);
    }
    return problems;
  });
}

// Fails when the element `selector` matches on the board reaches more than half a pixel past any
// of the board's edges. `name` names it in the message.
async function assertInsideBoard(board, selector, name) {
  const overhang = await board.evaluate((grid, target) => {
    const edges = grid.getBoundingClientRect();
    const box = grid.querySelector(target).getBoundingClientRect();
    return {
      top: edges.top - box.top,
      bottom: box.bottom - edges.bottom,
      left: edges.left - box.left,
      right: box.right - edges.right,
    };
  }, selector);
  for (const [edge, pixels] of Object.entries(overhang)) {
    assert.ok(pixels <= 0.5, `${name} reaches ${pixels} px past the board's ${edge} edge`);
  }
}

for (const screen of SCREENS) {
  describe(`the board at ${screen.name}`, () => {
    for (const language of screen.languages) {
      for (const mode of [PLAY, EDIT]) {
        test(`shows every control in ${mode.name} whole and uncovered in ${language.name}`, () =>
          withBoard(
            { route: mode.route, options: screen.options, language },
            async (page, board) => {
              assert.deepEqual(await findHiddenControls(board), []);
            },
          ));
      }
    }

    for (const mode of [PLAY, EDIT]) {
      test(`has no target smaller than 24 px in ${mode.name}`, () =>
        withBoard({ route: mode.route, options: screen.options }, (page) =>
          expectNoViolations(page, { rules: ['target-size'] }),
        ));
    }

    if (screen.fillsWindow) {
      test('gives the board at least three quarters of the window each way', () =>
        withBoard({ route: PLAY.route, options: screen.options }, async (page, board) => {
          const viewport = screen.options.viewport;
          const { width, height } = await board.boundingBox();
          assert.ok(width >= viewport.width * 0.75, `The board is only ${width} px wide`);
          assert.ok(height >= viewport.height * 0.75, `The board is only ${height} px tall`);
        }));
    }

    test('opens the draw color picker inside the board', () =>
      withBoard({ route: EDIT.route, options: screen.options }, async (page, board) => {
        await board.locator('.wm-color-picker-trigger').click();
        await board.locator('.wm-color-picker-panel').waitFor();
        await assertInsideBoard(board, '.wm-color-picker-panel', 'The draw color picker');
      }));
  });
}

// The board clips its overlays, so the stamp menu's category list has to open inside it: beside
// the menu on a wide board, and inside the menu on a narrow one, such as a phone's or the board
// between the side panels at 1024 × 768.
describe("the stamp menu's category list", () => {
  const screens = [
    ...SCREENS,
    {
      name: '1024 × 768',
      options: { viewport: { width: 1024, height: 768 } },
      languages: [ENGLISH],
    },
    {
      name: '1280 × 800',
      options: { viewport: { width: 1280, height: 800 } },
      languages: [ENGLISH],
    },
  ];
  for (const screen of screens) {
    for (const language of screen.languages) {
      test(`opens inside the board at ${screen.name} in ${language.name}`, () =>
        withBoard({ route: EDIT.route, options: screen.options, language }, async (page, board) => {
          await board.locator('.grid-controls-stamp-menu-trigger').click();
          await board.locator('.grid-controls-stamp-category-filter-trigger').click();
          await board.locator('.grid-controls-stamp-category-filter-menu').waitFor();
          await assertInsideBoard(
            board,
            '.grid-controls-stamp-category-filter-menu',
            'The category list',
          );
        }));
    }
  }
});

describe('the board editor on desktop', () => {
  test('has no target smaller than 24 px on a saved board', () =>
    withBoard(
      {
        route: EDIT.route,
        options: { viewport: { width: 1280, height: 900 } },
      },
      async (page) => {
        const lock = page.getByRole('button', { name: 'Lock rules' });
        await lock.waitFor();
        assert.ok(await lock.isEnabled(), 'The rules lock is disabled, so the board is not saved');
        await expectNoViolations(page, { rules: ['target-size'] });
      },
    ));
});
