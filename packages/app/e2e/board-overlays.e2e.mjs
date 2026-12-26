// Checks the play board's controls and their tooltips. At 320 × 740, in English and Spanish, and on
// a phone, no control in play or edit mode reaches past the board's edges or sits under another
// element, the draw color picker opens inside the board, and axe's target-size rule passes. The
// rule also runs on a saved board in edit mode on desktop, where the rules lock is enabled. The
// tooltips reach 4.5:1 in light and dark, stay while the pointer moves onto them, hide on Escape
// without moving the pointer or focus, and on the mini map's zoom row and the about panel stay
// inside the board or panel without covering Pan down.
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

// Opens `route` in `language` and `theme` with the saved board, waits for the board's minimap,
// centers the board in the window, and runs `check` with the page and the board.
async function withBoard({ route, options, language = ENGLISH, theme = 'light' }, check) {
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

// The trigger of the toolbar's Grab pan tooltip in play mode.
const GRAB_PAN = '.grid-overlay-controls .control-tooltip-trigger[data-tooltip="Grab pan"]';

const DESKTOP = { viewport: { width: 1280, height: 800 } };

// Returns, for each tooltip trigger `locator` matches, its tooltip text, the box its `::after`
// draws in the window, and the boxes of the ancestors that clip it. A pseudo-element has no
// getBoundingClientRect(), so the box comes from its containing block, offsets and transform.
function measureTooltips(locator) {
  return locator.evaluateAll((triggers) =>
    triggers.map((trigger) => {
      let block = trigger;
      while (block.parentElement && getComputedStyle(block).position === 'static') {
        block = block.parentElement;
      }
      const origin = block.getBoundingClientRect();
      const style = getComputedStyle(trigger, '::after');
      const shift = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
      const left = origin.left + block.clientLeft + parseFloat(style.left) + shift.e;
      const top = origin.top + block.clientTop + parseFloat(style.top) + shift.f;
      const clips = [];
      for (let node = trigger.parentElement; node !== document.body; node = node.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(node);
        if (overflowX === 'visible' && overflowY === 'visible') continue;
        const { left: l, top: t, right: r, bottom: b } = node.getBoundingClientRect();
        clips.push({
          name: node.classList[0] ?? node.localName,
          left: l,
          top: t,
          right: r,
          bottom: b,
        });
      }
      return {
        name: trigger.dataset.tooltip,
        box: {
          left,
          top,
          right: left + parseFloat(style.width),
          bottom: top + parseFloat(style.height),
        },
        clips,
      };
    }),
  );
}

// Lists each measured tooltip that one of its ancestors cuts off.
function findClippedTooltips(tooltips) {
  return tooltips.flatMap(({ name, box, clips }) =>
    clips
      .filter(
        (clip) =>
          box.left < clip.left - 0.5 ||
          box.top < clip.top - 0.5 ||
          box.right > clip.right + 0.5 ||
          box.bottom > clip.bottom + 0.5,
      )
      .map((clip) => `${name} is cut off by .${clip.name}`),
  );
}

// Whether the tooltip of `trigger` is showing.
function tooltipShows(trigger) {
  return trigger.evaluate((element) => {
    const style = getComputedStyle(element, '::after');
    return style.visibility === 'visible' && style.opacity === '1';
  });
}

// Polls `read` until it returns `expected`, or fails with `message` after `timeout` milliseconds.
async function waitFor(read, expected, message, timeout = 3000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if ((await read()) === expected) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(message);
}

// Returns the WCAG contrast ratio between two opaque colors given as 0-255 RGB channels.
function contrastRatio(first, second) {
  const luminance = (color) => {
    const [r, g, b] = color.slice(0, 3).map((channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('the board tooltips', () => {
  for (const theme of THEMES) {
    test(`have text at 4.5:1 or more against their background in the ${theme} theme`, () =>
      withBoard({ route: PLAY.route, options: DESKTOP, theme }, async (page) => {
        const trigger = page.locator(GRAB_PAN);
        await trigger.hover();
        await waitFor(
          () => tooltipShows(trigger),
          true,
          "Hovering Grab pan didn't show its tooltip",
        );
        // A canvas reads any CSS color syntax back as 8-bit RGBA.
        const { text, background } = await trigger.evaluate((element) => {
          const style = getComputedStyle(element, '::after');
          const canvas = document
            .createElement('canvas')
            .getContext('2d', { willReadFrequently: true });
          const read = (color) => {
            canvas.clearRect(0, 0, 1, 1);
            canvas.fillStyle = color;
            canvas.fillRect(0, 0, 1, 1);
            return [...canvas.getImageData(0, 0, 1, 1).data];
          };
          return { text: read(style.color), background: read(style.backgroundColor) };
        });
        assert.equal(background[3], 255, `The tooltip's background isn't opaque: ${background}`);
        assert.equal(text[3], 255, `The tooltip's text isn't opaque: ${text}`);
        const ratio = contrastRatio(text, background);
        assert.ok(
          ratio >= 4.5,
          `The tooltip's text is ${ratio.toFixed(2)}:1 against its background`,
        );
      }));
  }

  test('stay while the pointer moves onto them', () =>
    withBoard({ route: PLAY.route, options: DESKTOP }, async (page) => {
      const trigger = page.locator(GRAB_PAN);
      await trigger.hover();
      await waitFor(() => tooltipShows(trigger), true, "Hovering Grab pan didn't show its tooltip");
      const [{ box }] = await measureTooltips(trigger);
      const point = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
      await page.mouse.move(...point, { steps: 8 });
      await page.waitForTimeout(600);
      assert.ok(
        await tooltipShows(trigger),
        "Grab pan's tooltip hid when the pointer moved onto it",
      );
      assert.ok(
        await trigger.evaluate(
          (element, [x, y]) => element === document.elementFromPoint(x, y),
          point,
        ),
        "The pointer isn't on Grab pan's tooltip",
      );
    }));

  test('hide on Escape without moving the pointer or focus, until the pointer leaves', () =>
    withBoard({ route: PLAY.route, options: DESKTOP }, async (page) => {
      const trigger = page.locator(GRAB_PAN);
      await trigger.hover();
      await waitFor(() => tooltipShows(trigger), true, "Hovering Grab pan didn't show its tooltip");
      const focused = await page.evaluateHandle(() => document.activeElement);
      await page.keyboard.press('Escape');
      await waitFor(() => tooltipShows(trigger), false, "Escape didn't hide Grab pan's tooltip");
      assert.ok(
        await trigger.evaluate((element) => element.matches(':hover')),
        'The pointer moved',
      );
      assert.ok(
        await page.evaluate((element) => element === document.activeElement, focused),
        'Escape moved focus',
      );
      await page.waitForTimeout(400);
      assert.equal(await tooltipShows(trigger), false, 'The tooltip came back under the pointer');
      await page.mouse.move(1, 1);
      await trigger.hover();
      await waitFor(() => tooltipShows(trigger), true, "The tooltip didn't show again on hover");
    }));

  test('show on keyboard focus and hide on Escape, keeping focus', () =>
    withBoard({ route: PLAY.route, options: DESKTOP }, async (page) => {
      const trigger = page.locator(GRAB_PAN);
      const button = trigger.locator('button');
      await button.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      assert.ok(
        await button.evaluate(
          (element) => element === document.activeElement && element.matches(':focus-visible'),
        ),
        "Shift+Tab didn't bring keyboard focus back to Grab pan",
      );
      await waitFor(() => tooltipShows(trigger), true, "Keyboard focus didn't show the tooltip");
      await page.keyboard.press('Escape');
      await waitFor(() => tooltipShows(trigger), false, "Escape didn't hide the focused tooltip");
      assert.ok(
        await button.evaluate((element) => element === document.activeElement),
        'Escape moved focus off Grab pan',
      );
    }));

  for (const screen of [{ name: '1280 × 800', options: DESKTOP }, SCREENS[0]]) {
    for (const language of [ENGLISH, SPANISH]) {
      test(`on the mini map's zoom row stay on the board, clear of Pan down, at ${screen.name} in ${language.name}`, () =>
        withBoard({ route: PLAY.route, options: screen.options, language }, async (page, board) => {
          const tooltips = await measureTooltips(
            board.locator('.grid-overlay-minimap-zoom-row .control-tooltip-trigger'),
          );
          assert.equal(tooltips.length, 4, 'Expected four tooltips on the zoom row');
          const pan = await board.locator('.grid-overlay-minimap-pan-down button').boundingBox();
          const covering = tooltips
            .filter(
              ({ box }) =>
                box.left < pan.x + pan.width - 0.5 &&
                box.right > pan.x + 0.5 &&
                box.top < pan.y + pan.height - 0.5 &&
                box.bottom > pan.y + 0.5,
            )
            .map(({ name }) => `${name} covers Pan down`);
          assert.deepEqual([...findClippedTooltips(tooltips), ...covering], []);
        }));
    }
  }

  test('in the about panel stay inside it', () =>
    withBoard(
      { route: `play?pattern=${encodeURIComponent(SAVED_BOARD)}`, options: DESKTOP },
      async (page) => {
        const tooltips = await measureTooltips(page.locator('.play-about-settings-btn'));
        assert.equal(tooltips.length, 1, "The about panel's settings button is missing");
        assert.deepEqual(findClippedTooltips(tooltips), []);
      },
    ));
});
