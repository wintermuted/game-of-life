import type { Page } from '@playwright/test';
import { DEFAULT_RULES } from '@game-of-life/core';
import { BASE_PATH } from './basePath';

/** The port of the development server that playwright.config.ts starts with hosted sign-in on. */
export const SIGNED_IN_PORT = 4174;

/** The base URL of the development server with hosted sign-in on. */
export const SIGNED_IN_URL = `http://127.0.0.1:${SIGNED_IN_PORT}${BASE_PATH}`;

/**
 * Signs `page` in, by answering the identity server's session and board requests in the browser.
 * Only pages under {@link SIGNED_IN_URL} make those requests.
 * @param page - The page to sign in, before it opens a route.
 * @param account - The id of the account, which the app shows as its name.
 * @param title - The title of the one board saved to the account.
 */
export async function signIn(page: Page, account: string, title: string): Promise<void> {
  const board = {
    id: '00000000-0000-4000-8000-000000000001',
    title,
    revision: 1,
    updatedAt: '2026-12-20T12:00:00.000Z',
    grid: { '0,0': '#22c55e' },
    rules: DEFAULT_RULES,
    rulesLocked: false,
  };
  // Matches from the root, because the development server also serves modules under packages/api/.
  await page.route(
    ({ pathname }) => pathname.startsWith('/api/'),
    async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname.startsWith('/api/session')) {
        const serverNow = Date.now();
        await route.fulfill({
          json: {
            authenticated: true,
            app: 'game-of-life',
            csrf: 'csrf',
            userId: account,
            idle: { serverNow, expiresAt: serverNow + 900_000, warning: false },
          },
        });
      } else if (pathname === '/api/boards') {
        await route.fulfill({ json: [board] });
      } else if (pathname === `/api/boards/${board.id}`) {
        await route.fulfill({ json: board });
      } else {
        await route.abort();
      }
    },
  );
}
