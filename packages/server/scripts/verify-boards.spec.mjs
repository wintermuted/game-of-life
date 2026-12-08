import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { chromium } from 'playwright';
import { authorityWindow } from './verify-boards.mjs';

test('quota windows stop real browser polling and resume every editor without changing clocks', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const pages = [];
    for (let index = 0; index < 3; index++) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.evaluate(() => {
        window.polls = 0;
        window.editor = 'unsaved colored grid';
        setInterval(() => window.polls++, 20);
      });
      pages.push(page);
    }
    for (let index = 0; index < 3; index++) {
      const quiet = authorityWindow(browser, 400);
      await delay(100);
      const before = await Promise.all(pages.map((page) => page.evaluate(() => window.polls)));
      const started = Date.now();
      await delay(150);
      for (const [position, page] of pages.entries()) {
        assert.equal(await page.evaluate(() => window.polls), before[position]);
        assert.ok((await page.evaluate(() => Date.now())) >= started + 100);
        assert.equal(await page.evaluate(() => window.editor), 'unsaved colored grid');
      }
      await quiet;
      await delay(100);
      for (const [position, page] of pages.entries()) {
        assert.ok((await page.evaluate(() => window.polls)) > before[position]);
      }
    }
  } finally {
    await browser.close();
  }
});
