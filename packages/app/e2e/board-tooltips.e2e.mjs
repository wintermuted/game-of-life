// Checks the play board's tooltips. They reach 4.5:1 in light and dark, stay while the pointer moves
// onto them, even slowly across the mini map, show on keyboard focus, and hide on Escape without
// moving the pointer or focus. On the mini map's zoom row they stay on the board without covering
// Pan down, and on the toolbar they show whole on the board, on at most two lines, in play and edit
// mode, at 1280 × 800 and 320 × 740 in English and Spanish. In the about panel they stay inside the
// panel.
// Runs against the production build: `npx nx run @game-of-life/app:a11y`.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { THEMES } from '../../../tools/a11y/pages.mjs';
import {
  EDIT,
  ENGLISH,
  NARROW,
  PLAY,
  SAVED_BOARD,
  SPANISH,
  setUpBoardPages,
} from './board-page.mjs';
import {
  findClippedTooltips,
  findToolbarTooltipProblems,
  measureTooltips,
} from './tooltip-boxes.mjs';

const withBoard = setUpBoardPages();

// The trigger of the toolbar's Grab pan tooltip in play mode.
const GRAB_PAN = '.grid-overlay-controls .control-tooltip-trigger[data-tooltip="Grab pan"]';

const DESKTOP = { viewport: { width: 1280, height: 800 } };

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

  // The minimap's tooltips open above it or across it, away from their buttons, so they have to
  // stay while a slow pointer crosses the minimap. Each path ends on the tooltip's end that the
  // pointer reaches without passing over another button.
  for (const { name, screen, end } of [
    { name: 'Pan down', screen: { name: '1280 × 800', options: DESKTOP }, end: 'left' },
    { name: 'Maximize board', screen: NARROW, end: 'right' },
  ]) {
    test(`on the mini map stay while the pointer slowly crosses from ${name} onto its tooltip at ${screen.name}`, () =>
      withBoard({ route: PLAY.route, options: screen.options }, async (page, board) => {
        const trigger = board.locator(
          `.grid-overlay-minimap .control-tooltip-trigger[data-tooltip="${name}"]`,
        );
        const button = await trigger.locator('button').boundingBox();
        const from = [button.x + button.width / 2, button.y + button.height / 2];
        await page.mouse.move(...from);
        await waitFor(
          () => tooltipShows(trigger),
          true,
          `Hovering ${name} didn't show its tooltip`,
        );
        const [{ box }] = await measureTooltips(trigger);
        const to = [end === 'left' ? box.left + 4 : box.right - 4, (box.top + box.bottom) / 2];
        for (let step = 1; step <= 10; step += 1) {
          await page.mouse.move(
            ...from.map((start, axis) => start + ((to[axis] - start) * step) / 10),
          );
          await page.waitForTimeout(100);
        }
        assert.ok(await tooltipShows(trigger), `${name}'s tooltip hid on the way to it`);
        assert.ok(
          await trigger.evaluate(
            (element, [x, y]) => element === document.elementFromPoint(x, y),
            to,
          ),
          `The pointer isn't on ${name}'s tooltip`,
        );
      }));
  }

  // Several minimap tooltips open in the same place, so a held one mustn't paint over the focused
  // button's, nor the focused button's over the one the pointer brought up after it. Whichever came
  // last shows alone. In each pair the one that shouldn't show comes later in the DOM, so it paints
  // on top when both show.
  for (const { last, focused, held } of [
    { last: 'keyboard focus', focused: 'Pan up', held: 'Pan down' },
    { last: 'the pointer', focused: 'Pan down', held: 'Pan up' },
  ]) {
    const shown = last === 'keyboard focus' ? focused : held;
    test(`on the mini map show only ${shown}'s tooltip when ${last} moved last`, () =>
      withBoard({ route: PLAY.route, options: DESKTOP }, async (page, board) => {
        const minimap = board.locator('.grid-overlay-minimap');
        const button = (name) =>
          minimap.locator(`.control-tooltip-trigger[data-tooltip="${name}"] button`);
        const frame = await minimap.locator('.grid-overlay-minimap-frame').boundingBox();
        const holdThenRest = async () => {
          await button(held).hover();
          await page.mouse.move(frame.x + frame.width * 0.6, frame.y + frame.height * 0.6, {
            steps: 4,
          });
        };
        const isFocused = () =>
          button(focused).evaluate((element) => element === document.activeElement);
        if (last === 'keyboard focus') await holdThenRest();
        for (let presses = 0; presses < 60 && !(await isFocused()); presses += 1) {
          await page.keyboard.press('Tab');
        }
        assert.ok(await isFocused(), `Tab didn't reach ${focused}`);
        if (last === 'the pointer') await holdThenRest();
        const shownTooltips = () =>
          minimap.evaluate((element) =>
            [...element.querySelectorAll('.control-tooltip-trigger')]
              .filter((trigger) => {
                const style = getComputedStyle(trigger, '::after');
                return style.visibility === 'visible' && style.opacity !== '0';
              })
              .map((trigger) => trigger.dataset.tooltip)
              .join(', '),
          );
        const deadline = Date.now() + 3000;
        let tooltips = await shownTooltips();
        while (tooltips !== shown && Date.now() < deadline) {
          await page.waitForTimeout(50);
          tooltips = await shownTooltips();
        }
        assert.equal(tooltips, shown, `The mini map shows "${tooltips}", not only ${shown}`);
      }));
  }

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

  for (const screen of [{ name: '1280 × 800', options: DESKTOP }, NARROW]) {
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

      for (const mode of [PLAY, EDIT]) {
        test(`on the toolbar show whole on the board, on at most two lines, at ${screen.name} in ${mode.name} in ${language.name}`, () =>
          withBoard(
            { route: mode.route, options: screen.options, language },
            async (page, board) => {
              assert.deepEqual(await findToolbarTooltipProblems(page, board), []);
            },
          ));
      }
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
