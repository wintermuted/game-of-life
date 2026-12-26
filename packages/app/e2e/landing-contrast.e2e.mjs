// Checks that the text over Home's showcase board stays readable whatever the board shows behind
// it (WCAG 1.4.3 Contrast (Minimum)): the pattern name, its System and ruleset links and the
// pattern counter reach 4.5:1 over every color the board draws, empty and live cells alike, in
// light and dark. axe can't read a canvas, so the test paints the board each color and measures
// the pixels behind the text.
// Runs against the production build with the page checks: `npx nx run @game-of-life/app:a11y`.
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { THEMES, launchBrowser, startPreview } from '../../../tools/a11y/pages.mjs';

const configFile = path.resolve(import.meta.dirname, '../vite.config.mts');
const BOARD = '.landing-sim-canvas-wrap canvas';

// The text over the board, as [name, selector, index of the match].
const TEXTS = [
  ['The pattern name', '.landing-pattern-title-link', 0],
  ['The System link', '.landing-pattern-details a', 0],
  ['The ruleset link', '.landing-pattern-details a', 1],
  ['The pattern counter', '.landing-pattern-count', 0],
];

let server;
let browser;
let decoder;

before(async () => {
  server = await startPreview(configFile);
  browser = await launchBrowser();
  decoder = await browser.newPage();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

// Returns the WCAG relative luminance of an [r, g, b] color with channels from 0 to 255.
function luminance(rgb) {
  const [r, g, b] = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Returns the WCAG contrast ratio of two [r, g, b] colors.
function contrast(a, b) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

// Waits for the page to paint twice, so the board has drawn its latest state.
function settle(page) {
  return page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

// Returns the colors the board draws for every showcase pattern, as hex colors, ignoring colors
// on fewer than 50 pixels, which are antialiasing where lines meet.
async function boardColors(page) {
  const counter = await page.locator('.landing-pattern-count').textContent();
  const patterns = Number(/(\d+)\D*$/.exec(counter)[1]);
  const totals = new Map();
  for (let pattern = 0; pattern < patterns; pattern++) {
    await settle(page);
    const counts = await page.locator(BOARD).evaluate((canvas) => {
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      const found = {};
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] !== 255) continue;
        const rgb = [data[i], data[i + 1], data[i + 2]];
        const color = `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
        found[color] = (found[color] ?? 0) + 1;
      }
      return found;
    });
    for (const [color, count] of Object.entries(counts)) {
      totals.set(color, (totals.get(color) ?? 0) + count);
    }
    await page.getByRole('button', { name: 'Show next pattern' }).click();
  }
  await settle(page);
  return [...totals].filter(([, count]) => count >= 50).map(([color]) => color);
}

// Returns each text's color as [r, g, b, a] and a screenshot clip around its characters, then
// hides the characters, so a screenshot of the clip shows only what's behind them. Transitions are
// turned off first, so the characters vanish at once instead of fading out.
function hideTexts(page) {
  return page.evaluate((texts) => {
    const style = document.createElement('style');
    style.textContent = '*, ::before, ::after { transition: none !important; }';
    document.head.append(style);
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    return texts.map(([, selector, index]) => {
      const element = document.querySelectorAll(selector)[index];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        for (const rect of range.getClientRects()) {
          left = Math.min(left, rect.left);
          top = Math.min(top, rect.top);
          right = Math.max(right, rect.right);
          bottom = Math.max(bottom, rect.bottom);
        }
      }
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = getComputedStyle(element).color;
      context.fillRect(0, 0, 1, 1);
      const color = Array.from(context.getImageData(0, 0, 1, 1).data);
      element.style.color = 'transparent';
      const x = Math.floor(left);
      const y = Math.floor(top);
      return {
        color,
        clip: { x, y, width: Math.ceil(right) - x, height: Math.ceil(bottom) - y },
      };
    });
  }, TEXTS);
}

// Paints the whole board one color.
async function paintBoard(page, color) {
  await page.locator(BOARD).evaluate((canvas, fill) => {
    const context = canvas.getContext('2d');
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = fill;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.restore();
  }, color);
  await settle(page);
}

// Returns the lowest contrast between the [r, g, b, a] text `color`, blended over each pixel of
// the page inside `clip`, and that pixel.
async function lowestContrast(page, clip, color) {
  const screenshot = await page.screenshot({ clip });
  const data = await decoder.evaluate(async (source) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(0, 0, image.width, image.height).data);
  }, screenshot.toString('base64'));
  const alpha = color[3] / 255;
  let lowest = Infinity;
  for (let i = 0; i < data.length; i += 4) {
    const behind = [data[i], data[i + 1], data[i + 2]];
    const text = behind.map((value, channel) => color[channel] * alpha + value * (1 - alpha));
    lowest = Math.min(lowest, contrast(text, behind));
  }
  return lowest;
}

for (const theme of THEMES) {
  test(`Home's showcase text reaches 4.5:1 over every board color in the ${theme} theme`, async () => {
    const context = await browser.newContext({ colorScheme: theme, reducedMotion: 'reduce' });
    try {
      await context.addInitScript((mode) => localStorage.setItem('themeMode', mode), theme);
      const page = await context.newPage();
      await page.goto(server.url, { waitUntil: 'networkidle' });
      await page.locator('main').waitFor();
      const colors = await boardColors(page);
      assert.ok(colors.length >= 2, `The board drew only ${colors.join(', ')}`);
      const texts = await hideTexts(page);
      const failures = [];
      for (const color of colors) {
        await paintBoard(page, color);
        for (const [index, [name]] of TEXTS.entries()) {
          const lowest = await lowestContrast(page, texts[index].clip, texts[index].color);
          if (lowest < 4.5) failures.push(`${name} is ${lowest.toFixed(2)}:1 over ${color} cells`);
        }
      }
      assert.deepEqual(failures, [], `Under 4.5:1 over the board:\n${failures.join('\n')}`);
    } finally {
      await context.close();
    }
  });
}
