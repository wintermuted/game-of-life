// Checks each Pixel Art Builder view and dialog against WCAG 2.2 AA with axe, in light
// and dark themes. Runs against the production build:
// `npx nx run @game-of-life/pixel-art-app:a11y`.
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import {
  THEMES,
  expectNoViolations,
  launchBrowser,
  startPreview,
} from '../../../tools/a11y/pages.mjs';

const configFile = path.resolve(import.meta.dirname, '../vite.config.ts');

// Each view is reached from the editor (index.html) with the pointer, then checked.
// The canvas panel entry (canvas.html) needs Copilot canvas credentials and is not
// reachable from a browser on its own.
const VIEWS = [
  { name: 'editor', open: async () => {} },
  {
    name: 'examples tab',
    open: (page) => page.getByRole('tab', { name: 'Examples' }).click(),
  },
  {
    name: 'combine tab',
    open: (page) => page.getByRole('tab', { name: 'Combine' }).click(),
  },
  {
    name: 'animated example',
    open: async (page) => {
      await page.getByRole('tab', { name: 'Examples' }).click();
      await page
        .getByRole('button', { name: /^Open example Knight/ })
        .first()
        .click();
    },
  },
  {
    name: 'new artwork dialog',
    open: async (page) => {
      await page.getByRole('button', { name: 'New', exact: true }).click();
      await page.getByRole('dialog', { name: 'New pixel art' }).waitFor();
    },
  },
  {
    name: 'spritesheet import dialog',
    open: async (page) => {
      await page.getByRole('button', { name: 'Import', exact: true }).click();
      await page.getByRole('button', { name: 'PNG spritesheet' }).click();
      await page.getByRole('dialog', { name: 'Import PNG spritesheet' }).waitFor();
    },
  },
  {
    name: 'asset credits page',
    open: async (page) => {
      await page.getByRole('button', { name: 'Asset credits' }).click();
      await page.getByRole('button', { name: /back/i }).waitFor();
    },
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

for (const theme of THEMES) {
  describe(`views in the ${theme} theme`, () => {
    for (const { name, open } of VIEWS) {
      test(`${name} has no WCAG 2.2 AA violations`, async () => {
        const context = await browser.newContext({ colorScheme: theme, reducedMotion: 'reduce' });
        try {
          const page = await context.newPage();
          await page.goto(server.url, { waitUntil: 'networkidle' });
          await page.getByRole('heading', { name: 'Pixel Art Builder' }).waitFor();
          await open(page);
          await expectNoViolations(page);
        } finally {
          await context.close();
        }
      });
    }
  });
}
