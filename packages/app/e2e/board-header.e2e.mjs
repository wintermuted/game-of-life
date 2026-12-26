// Checks that the play page's board header shows the whole board title on a phone (WCAG 1.4.10
// Reflow), in English and in Spanish, whose labels are longer. The badge and the actions move
// below the title when they don't fit beside it, rather than squeezing it to a few letters.
// Runs against the production build with the page checks: `npx nx run @game-of-life/app:a11y`.
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { launchBrowser, startPreview } from '../../../tools/a11y/pages.mjs';

const configFile = path.resolve(import.meta.dirname, '../vite.config.mts');

// A new board in edit mode has the widest header: its title, the Unsaved board badge and Save.
const BOARDS = [
  ['a new board in edit mode', 'play?pattern=e30%3D&mode=edit'],
  ['a pattern in play mode', 'play'],
];
const PHONES = [
  [360, 740],
  [320, 640],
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

for (const [board, route] of BOARDS) {
  for (const lng of ['en', 'es']) {
    for (const [width, height] of PHONES) {
      test(`the header of ${board} shows its whole title at ${width} × ${height} in ${lng}`, async () => {
        const page = await browser.newPage({
          viewport: { width, height },
          reducedMotion: 'reduce',
        });
        try {
          const url = new URL(route, server.url);
          url.searchParams.set('lng', lng);
          await page.goto(url.href);
          const title = page.locator('.playground-header-title-text');
          await title.waitFor();
          const { text, shown, full } = await title.evaluate((element) => ({
            text: element.textContent,
            shown: element.clientWidth,
            full: element.scrollWidth,
          }));
          assert.ok(full <= shown + 1, `"${text}" shows ${shown}px of its ${full}px`);
        } finally {
          await page.close();
        }
      });
    }
  }
}
