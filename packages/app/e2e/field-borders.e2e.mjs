// Checks that text fields and selects have borders of at least 3:1 against the surface behind them
// and against their own fill, at rest, in the light and dark themes (WCAG 1.4.11 Non-text
// Contrast): Explore's search and Group patterns, the editor's Active ruleset, the Custom Pattern
// coordinates field, the stamp menu's search, the draw color picker's Custom color hex field, and
// the fields of the save and pattern info dialogs.
// Runs against the production build: `npx nx run @game-of-life/app:a11y`.
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { THEMES, launchBrowser, startPreview } from '../../../tools/a11y/pages.mjs';
import { STATES } from './routes.mjs';

const configFile = path.resolve(import.meta.dirname, '../vite.config.mts');

// An empty board in the editor. Saved under a title, the same board shows its pattern info with
// the button that opens its details dialog.
const EDITOR = 'play?pattern=e30%3D&mode=edit';
const SAVED_BOARD = 'e30=';

// WCAG 1.4.11's minimum for the parts of a control that identify it.
const MINIMUM_RATIO = 3;

// Returns the `open` function of the state with this name in routes.mjs.
function openState(name) {
  return STATES.find((state) => state.name === name).open;
}

// Where the fields are: the route, what to open there, the element that holds the fields, and the
// names of the fields that must be found in it. `saved` opens the route with the saved board.
const VIEWS = [
  {
    name: "Explore's filters",
    route: 'explore',
    scope: 'main',
    fields: ['Search patterns or categories', 'Group patterns'],
  },
  {
    name: "the editor's rules",
    route: EDITOR,
    scope: '.diagnostics-section-rules',
    fields: ['Active ruleset'],
  },
  {
    name: 'the Custom Pattern tab',
    route: 'play',
    scope: '[role="tabpanel"][id$="-panel-custom"]',
    open: async (page) => {
      await openState('patterns tab')(page);
      await page.locator('[role="tab"][id$="-tab-custom"]').click();
      await page.locator('[role="tabpanel"][id$="-panel-custom"] textarea').waitFor();
    },
    fields: ['Paste coordinates here...'],
  },
  {
    name: 'the stamp menu',
    route: EDITOR,
    scope: 'details.grid-controls-stamp-menu',
    open: openState('stamp menu'),
    fields: ['Search patterns'],
  },
  {
    name: 'the draw color picker',
    route: EDITOR,
    scope: 'details.wm-color-picker',
    open: openState('draw color picker'),
    fields: ['Custom color hex'],
  },
  {
    name: 'the save board dialog',
    route: EDITOR,
    scope: '[role="dialog"]',
    open: openState('save board dialog'),
    fields: ['Pattern name', 'Category', 'Description', 'Tags'],
  },
  {
    name: 'the pattern info dialog',
    route: EDITOR,
    saved: true,
    scope: '[role="dialog"]',
    open: async (page) => {
      await page.locator('.play-about-settings-btn').first().click();
      await page.getByRole('dialog').waitFor();
    },
    fields: ['Pattern name', 'Category', 'Description', 'Tags'],
  },
];

// Measures every visible text field, select and textarea in `scope` once its transitions end:
// its name, border, and the contrast of its border with the surface behind it and with its fill.
function measureFields(scope) {
  return scope.evaluate(async (element) => {
    const fields = [...element.querySelectorAll('input, select, textarea')].filter((field) => {
      if (/^(checkbox|radio|range|color|hidden|button|submit|reset|file|image)$/.test(field.type)) {
        return false;
      }
      const box = field.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && field.checkVisibility({ visibilityProperty: true });
    });
    await Promise.all(
      fields.flatMap((field) => field.getAnimations()).map((animation) => animation.finished),
    );

    // Computed colors are rgb() or rgba(), or color(srgb) with 0-1 channels for color-mix().
    const parse = (value) => {
      const srgb = value.match(/^color\(srgb ([^)]+)\)$/);
      const parts = (srgb ? srgb[1] : value.match(/\(([^)]+)\)/)[1]).split(/[\s,/]+/).map(Number);
      const [r, g, b] = parts.slice(0, 3).map((channel) => (srgb ? channel * 255 : channel));
      return [r, g, b, parts[3] ?? 1];
    };
    const over = (top, bottom) => [
      ...top.slice(0, 3).map((channel, i) => channel * top[3] + bottom[i] * (1 - top[3])),
      1,
    ];
    // The opaque color behind `node`: its first opaque ancestor with any translucent ones on top.
    const surfaceBehind = (node) => {
      const layers = [];
      for (let current = node; current; current = current.parentElement) {
        const color = parse(getComputedStyle(current).backgroundColor);
        if (color[3] > 0) layers.unshift(color);
        if (color[3] === 1) break;
      }
      return layers.reduce((below, layer) => over(layer, below), [255, 255, 255, 1]);
    };
    const luminance = (color) => {
      const [r, g, b] = color.slice(0, 3).map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (first, second) => {
      const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
      return (lighter + 0.05) / (darker + 0.05);
    };
    const hex = (color) =>
      `#${color
        .slice(0, 3)
        .map((channel) => Math.round(channel).toString(16).padStart(2, '0'))
        .join('')}`;

    return fields.map((field) => {
      const style = getComputedStyle(field);
      const surface = surfaceBehind(field.parentElement);
      const fill = over(parse(style.backgroundColor), surface);
      const border = over(parse(style.borderTopColor), fill);
      return {
        name:
          field.labels?.[0]?.textContent.trim() ||
          field.getAttribute('aria-label') ||
          field.placeholder,
        borderStyle: `${style.borderTopWidth} ${style.borderTopStyle}`,
        hasBorder: parseFloat(style.borderTopWidth) >= 1 && style.borderTopStyle !== 'none',
        colors: `${hex(border)} on ${hex(surface)}, filled ${hex(fill)}`,
        ratio: Math.min(ratio(border, surface), ratio(border, fill)),
      };
    });
  });
}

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

for (const theme of THEMES) {
  describe(`field borders in the ${theme} theme`, () => {
    for (const view of VIEWS) {
      test(`fields in ${view.name} have borders of ${MINIMUM_RATIO}:1 or more`, async () => {
        const context = await browser.newContext({
          viewport: { width: 1280, height: 720 },
          colorScheme: theme,
          reducedMotion: 'reduce',
        });
        await context.addInitScript(
          ({ mode, saved, hash }) => {
            localStorage.setItem('themeMode', mode);
            if (!saved) return;
            localStorage.setItem(
              'gol.storage.savedBoards',
              JSON.stringify([{ hash, title: 'Saved board' }]),
            );
            localStorage.setItem(
              'gol.storage.savedTemplateNames',
              JSON.stringify({ [hash]: 'Saved board' }),
            );
          },
          { mode: theme, saved: Boolean(view.saved), hash: SAVED_BOARD },
        );
        try {
          const page = await context.newPage();
          await page.goto(new URL(view.route, server.url).href, { waitUntil: 'networkidle' });
          await page.locator('main').waitFor();
          await view.open?.(page);
          // A focused field shows its focus color instead of its border.
          await page.evaluate(() => document.activeElement?.blur());

          const fields = await measureFields(page.locator(view.scope).first());
          assert.deepEqual(
            view.fields.filter((name) => !fields.some((field) => field.name === name)),
            [],
            `Fields missing from ${view.name}`,
          );
          for (const field of fields) {
            assert.ok(field.hasBorder, `"${field.name}" has no border: ${field.borderStyle}`);
            assert.ok(
              field.ratio >= MINIMUM_RATIO,
              `"${field.name}" has a border of ${field.ratio.toFixed(2)}:1: ${field.colors}`,
            );
          }
        } finally {
          await context.close();
        }
      });
    }
  });
}
