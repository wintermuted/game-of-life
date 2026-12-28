import indexHtml from '../index.html?raw';
import redirectHtml from '../public/404.html?raw';
import manifest from '../public/manifest.json';
import { renderSiteUrl } from './hosting';
import { renderShell, SHELL_TEXT } from './i18n/shell';

const title = 'Game of Life | Draw, change the rules and share';
const description =
  'Try a starter pattern, switch rulesets and share the board by URL. Save experiments in your browser.';
const SITE = 'https://example.org/repo-name/';

/** Returns index.html's head as a build with the `site` address writes it. */
function readHead(site: string | undefined): Document {
  return new DOMParser().parseFromString(
    renderSiteUrl(renderShell(indexHtml, SHELL_TEXT[0]), site),
    'text/html',
  );
}

function metaContent(page: Document, attribute: 'name' | 'property', key: string): string[] {
  return Array.from(page.querySelectorAll(`meta[${attribute}="${key}"]`)).map(
    (element) => element.getAttribute('content') ?? '',
  );
}

describe('index.html link-preview metadata', () => {
  test('sets the page title and meta description', () => {
    const page = readHead(SITE);

    expect(page.title).toBe(title);
    expect(metaContent(page, 'name', 'description')).toStrictEqual([description]);
  });

  test('sets matching Open Graph tags for the site address', () => {
    const page = readHead(SITE);

    expect(metaContent(page, 'property', 'og:type')).toStrictEqual(['website']);
    expect(metaContent(page, 'property', 'og:site_name')).toStrictEqual(['Game of Life']);
    expect(metaContent(page, 'property', 'og:title')).toStrictEqual([title]);
    expect(metaContent(page, 'property', 'og:description')).toStrictEqual([description]);
    expect(metaContent(page, 'property', 'og:url')).toStrictEqual([SITE]);
  });

  test('leaves og:url out of a build without a site address', () => {
    const page = readHead(undefined);

    expect(metaContent(page, 'property', 'og:url')).toStrictEqual([]);
    expect(metaContent(page, 'property', 'og:title')).toStrictEqual([title]);
  });

  test('names no host, so absolute URLs come only from the site address', () => {
    const page = new DOMParser().parseFromString(indexHtml, 'text/html');
    const values = [...page.querySelectorAll('[href], [src], [content]')].map(
      (element) =>
        element.getAttribute('href') ??
        element.getAttribute('src') ??
        element.getAttribute('content'),
    );

    expect(values.filter((value) => /^(?:[a-z]+:)?\/\//i.test(value ?? ''))).toStrictEqual([]);
  });

  test('sets matching Twitter card tags without a preview image', () => {
    const page = readHead(SITE);

    expect(metaContent(page, 'name', 'twitter:card')).toStrictEqual(['summary']);
    expect(metaContent(page, 'name', 'twitter:title')).toStrictEqual([title]);
    expect(metaContent(page, 'name', 'twitter:description')).toStrictEqual([description]);
    expect(page.querySelector('meta[property="og:image"], meta[name="twitter:image"]')).toBeNull();
  });
});

describe('app name outside index.html', () => {
  test('names the installed app Game of Life', () => {
    expect({ name: manifest.name, shortName: manifest.short_name }).toStrictEqual({
      name: 'Game of Life',
      shortName: 'Game of Life',
    });
  });

  test('gives the deep-link redirect page the same title', () => {
    expect(new DOMParser().parseFromString(redirectHtml, 'text/html').title).toBe(title);
  });
});
