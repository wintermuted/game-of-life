import indexHtml from '../index.html?raw';
import redirectHtml from '../public/404.html?raw';
import manifest from '../public/manifest.json';
import { renderShell, SHELL_TEXT } from './i18n/shell';

const title = 'Game of Life | Draw, change the rules and share';
const description =
  'Try a starter pattern, switch rulesets and share the board by URL. Save experiments in your browser.';

function readHead(): Document {
  return new DOMParser().parseFromString(renderShell(indexHtml, SHELL_TEXT[0]), 'text/html');
}

function metaContent(page: Document, attribute: 'name' | 'property', key: string): string[] {
  return Array.from(page.querySelectorAll(`meta[${attribute}="${key}"]`)).map(
    (element) => element.getAttribute('content') ?? '',
  );
}

describe('index.html link-preview metadata', () => {
  test('sets the page title and meta description', () => {
    const page = readHead();

    expect(page.title).toBe(title);
    expect(metaContent(page, 'name', 'description')).toStrictEqual([description]);
  });

  test('sets matching Open Graph tags for the production URL', () => {
    const page = readHead();

    expect(metaContent(page, 'property', 'og:type')).toStrictEqual(['website']);
    expect(metaContent(page, 'property', 'og:site_name')).toStrictEqual(['Game of Life']);
    expect(metaContent(page, 'property', 'og:title')).toStrictEqual([title]);
    expect(metaContent(page, 'property', 'og:description')).toStrictEqual([description]);
    expect(metaContent(page, 'property', 'og:url')).toStrictEqual([
      'https://wintermuted.github.io/game-of-life/',
    ]);
  });

  test('sets matching Twitter card tags without a preview image', () => {
    const page = readHead();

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
