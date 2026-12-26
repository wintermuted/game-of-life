// Checks the board's minimap against the controls around it. In play and edit mode the toolbar,
// the coordinate readout and the minimap don't overlap, from phones to desktop windows, and from
// 1024 to 1059 px the minimap's Center view and Maximize board stay uncovered when focused. The
// minimap's tooltips stay on the board, on at most two lines and clear of its other buttons, in
// English and Spanish, and pseudo-locale.e2e.ts checks them in the pseudo-locales. A press on a
// tooltip reaches the button the tooltip covers.
// Runs against the production build: `npx nx run @game-of-life/app:a11y`.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EDIT, ENGLISH, NARROW, PLAY, SPANISH, setUpBoardPages } from './board-page.mjs';
import { findMinimapTooltipProblems, overlaps } from './tooltip-boxes.mjs';

const withBoard = setUpBoardPages();

// Returns a screen `width` × `height` CSS px.
function screenOf(width, height) {
  return { name: `${width} × ${height}`, options: { viewport: { width, height } } };
}

// From 1024 px Play puts its panels beside the board, which leaves the board 342 px wide at 1024 and
// 377 px at 1059, where the readout covered the minimap, and short on a short window, where the
// toolbar did.
const LAYOUT_SCREENS = [
  { ...NARROW, languages: [ENGLISH] },
  { ...screenOf(1023, 575), languages: [ENGLISH] },
  { ...screenOf(1024, 576), languages: [ENGLISH] },
  { ...screenOf(1024, 700), languages: [ENGLISH, SPANISH] },
  { ...screenOf(1059, 700), languages: [ENGLISH, SPANISH] },
  { ...screenOf(1280, 720), languages: [ENGLISH] },
];

// Returns the boxes of the board's toolbar, readout and minimap, and of the board itself.
function measureOverlays(board) {
  return board.evaluate((grid) => {
    const boxOf = (element) => {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      return { left, top, right, bottom };
    };
    return {
      board: boxOf(grid),
      parts: Object.entries({
        toolbar: '.grid-overlay-controls',
        readout: '.grid-overlay-readout',
        minimap: '.grid-overlay-minimap',
      }).map(([name, selector]) => ({ name, box: boxOf(grid.querySelector(selector)) })),
    };
  });
}

describe('the toolbar, the readout and the minimap', () => {
  for (const screen of LAYOUT_SCREENS) {
    for (const language of screen.languages) {
      for (const mode of [PLAY, EDIT]) {
        test(`stay apart and on the board at ${screen.name} in ${mode.name} in ${language.name}`, () =>
          withBoard(
            { route: mode.route, options: screen.options, language },
            async (page, board) => {
              const { board: edges, parts } = await measureOverlays(board);
              const problems = parts
                .filter(
                  ({ box }) =>
                    box.left < edges.left - 0.5 ||
                    box.top < edges.top - 0.5 ||
                    box.right > edges.right + 0.5 ||
                    box.bottom > edges.bottom + 0.5,
                )
                .map(({ name }) => `The ${name} reaches past the board's edge`);
              parts.forEach((part, index) => {
                for (const other of parts.slice(index + 1)) {
                  if (overlaps(part.box, other.box)) {
                    problems.push(`The ${part.name} and the ${other.name} overlap`);
                  }
                }
              });
              assert.deepEqual(problems, []);
            },
          ));
      }
    }
  }
});

describe("the minimap's Center view and Maximize board", () => {
  for (const width of [1024, 1059]) {
    test(`stay uncovered when focused at ${width} × 700`, () =>
      withBoard(
        { route: PLAY.route, options: screenOf(width, 700).options },
        async (page, board) => {
          for (const name of ['Center view', 'Maximize board']) {
            const button = board.getByRole('button', { name, exact: true });
            await button.focus();
            const cover = await button.evaluate((element) => {
              const box = element.getBoundingClientRect();
              const y = box.top + box.height / 2;
              const top = [box.left + 2, box.left + box.width / 2, box.right - 2]
                .map((x) => document.elementFromPoint(x, y))
                .find((found) => !found || !element.contains(found));
              return top === undefined ? null : (top?.className ?? 'nothing');
            });
            assert.equal(cover, null, `${cover} covers ${name} while it has focus`);
          }
        },
      ));
  }
});

describe("the minimap's tooltips", () => {
  for (const screen of [screenOf(1280, 800), screenOf(1024, 700), NARROW]) {
    for (const language of [ENGLISH, SPANISH]) {
      test(`stay on the board, on at most two lines, clear of its other buttons, at ${screen.name} in ${language.name}`, () =>
        withBoard({ route: PLAY.route, options: screen.options, language }, async (page, board) => {
          assert.deepEqual(await findMinimapTooltipProblems(page, board), []);
        }));
    }
  }
});

// On a 320 px board in Spanish, the toolbar's Fill selection tooltip is wider than the room
// beside the toolbar, so it reaches over the minimap's Pan left.
describe('a press on a tooltip', () => {
  test('reaches the button it covers at the first press', () =>
    withBoard(
      { route: EDIT.route, options: NARROW.options, language: SPANISH },
      async (page, board) => {
        const fill = board.locator(
          '.grid-overlay-controls .control-tooltip-trigger[data-tooltip="Rellenar celdas seleccionadas"]',
        );
        const readout = board.locator('.grid-overlay-readout-coordinates').first();
        const before = await readout.textContent();
        await fill.hover();
        const pan = await board.locator('.grid-overlay-minimap-pan-left button').boundingBox();
        const point = [pan.x + pan.width / 2, pan.y + pan.height / 2];
        await page.mouse.move(...point, { steps: 8 });
        assert.ok(
          await fill.evaluate(
            (element, [x, y]) => element === document.elementFromPoint(x, y),
            point,
          ),
          "Fill selection's tooltip doesn't cover Pan left, so this check needs another tooltip",
        );
        await page.mouse.click(...point);
        const deadline = Date.now() + 3000;
        while ((await readout.textContent()) === before && Date.now() < deadline) {
          await page.waitForTimeout(50);
        }
        assert.notEqual(
          await readout.textContent(),
          before,
          "Pressing on the tooltip didn't pan the board left",
        );
      },
    ));
});
