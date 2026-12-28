// Checks that a static host's English shell moves to the reader's language's shell before the
// app starts, as GitHub Pages serves it. Runs against the preview build with
// `npx nx run @game-of-life/app:pseudo-locale`.
import { expect, test, type Page } from '@playwright/test';
import en from '../src/i18n/locales/en';
import es from '../src/i18n/locales/es';
import { BASE_PATH } from './basePath';

/** Stops the app's scripts, so the page shows only what its shell holds. */
async function blockApp(page: Page): Promise<void> {
  await page.route(/\/assets\/[^/]+\.js(?:\?.*)?$/, (route) => route.abort());
}

/** Returns the shell's language, title and description as the page shows them. */
async function shellOf(page: Page) {
  return page.evaluate(() => ({
    lang: document.documentElement.lang,
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.getAttribute('content'),
  }));
}

/** Records each request for a language shell. */
function shellRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/\/index\.[^/]+\.html/.test(request.url())) requests.push(new URL(request.url()).pathname);
  });
  return requests;
}

const SPANISH_SHELL = { lang: 'es', title: es.app.documentTitle, description: es.app.description };
const ENGLISH_SHELL = { lang: 'en', title: en.app.documentTitle, description: en.app.description };
const SPANISH_SHELL_PATH = `${BASE_PATH}index.es.html`;
/** Matches the play page's address, without a query. */
const PLAY = (url: URL): boolean => url.pathname + url.search === `${BASE_PATH}play`;

test.describe('a Spanish browser', () => {
  test.use({ locale: 'es-ES' });

  for (const [route, url] of [
    ['play?speed=2', `${BASE_PATH}play?speed=2`],
    // A host that doesn't resolve extensionless URLs serves play/index.html here.
    ['play/?speed=2', `${BASE_PATH}play/?speed=2`],
    // GitHub Pages answers a route with 404.html, which moves to the base in this form.
    ['?/patterns&q=glider', `${BASE_PATH}patterns?q=glider`],
  ]) {
    test(`gets the Spanish shell at ${route} before the app starts`, async ({ page }) => {
      const requests = shellRequests(page);
      await blockApp(page);
      await page.goto(route);

      await expect(page).toHaveURL((current) => current.pathname + current.search === url);
      expect(await shellOf(page)).toStrictEqual(SPANISH_SHELL);
      expect(requests).toStrictEqual([SPANISH_SHELL_PATH]);
    });
  }

  test('starts the app in Spanish on the route it asked for', async ({ page }) => {
    await page.goto('play');

    await expect(page).toHaveURL(PLAY);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.getByRole('link', { name: 'Juego de la Vida de Conway' })).toBeVisible();
  });

  test('keeps the English shell when English is the saved choice', async ({ page }) => {
    const requests = shellRequests(page);
    await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
    await blockApp(page);
    await page.goto('play');

    expect(await shellOf(page)).toStrictEqual(ENGLISH_SHELL);
    expect(requests).toStrictEqual([]);
  });

  test('moves once when the host answers a missing shell with the English one', async ({
    page,
  }) => {
    const english = await (await page.request.get('index.html')).text();
    const requests = shellRequests(page);
    await page.route(/\/index\.es\.html(?:\?.*)?$/, (route) =>
      route.fulfill({ body: english, contentType: 'text/html' }),
    );
    await blockApp(page);
    await page.goto('play');

    await expect(page).toHaveURL(PLAY);
    expect(await shellOf(page)).toStrictEqual(ENGLISH_SHELL);
    expect(requests).toStrictEqual([SPANISH_SHELL_PATH]);
  });
});

for (const locale of ['en-US', 'fr-FR']) {
  test.describe(`a browser in ${locale}`, () => {
    test.use({ locale });

    test('keeps the English shell', async ({ page }) => {
      const requests = shellRequests(page);
      await blockApp(page);
      await page.goto('play');

      expect(await shellOf(page)).toStrictEqual(ENGLISH_SHELL);
      expect(requests).toStrictEqual([]);
    });
  });
}
