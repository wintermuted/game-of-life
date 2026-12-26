// Checks the play board's tooltips. They reach 4.5:1 in light and dark, stay while the pointer moves
// onto them, show on keyboard focus, and hide on Escape without moving the pointer or focus. On the
// mini map's zoom row they stay on the board without covering Pan down, at 1280 × 800 and 320 × 740
// in English and Spanish, and in the about panel they stay inside the panel.
// Runs against the production build: `npx nx run @game-of-life/app:a11y`.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { THEMES } from '../../../tools/a11y/pages.mjs';
import { ENGLISH, NARROW, PLAY, SAVED_BOARD, SPANISH, setUpBoardPages } from './board-page.mjs';

const withBoard = setUpBoardPages();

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
