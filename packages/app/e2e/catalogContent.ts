import { patterns } from '@game-of-life/core';
import { LANDING_SHOWCASE_PATTERNS } from '../src/app/components/landingShowcaseGrid';
import { seededUserPatterns } from '../src/app/data/socialPatternCatalog';

/**
 * Matches the text as whole English words, so `Gun` does not hide the start of `Gunnery`.
 * Only ASCII neighbors count: the pseudo-locales pad strings with accented letters, such as
 * the `ŀ` right after an interpolated name.
 */
function wholeText(text: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`);
}

const CONTENT_TEXT = new Set<string>([
  // Pattern names, categories and tags are English content in every language.
  // See "Catalog data: content or UI text" in docs/internationalization.md.
  ...patterns.flatMap(({ name, category, tags = [] }) => [name, category, ...tags]),
  ...LANDING_SHOWCASE_PATTERNS.map(({ name }) => name),
  // The demo patterns and the demo people who made them are seeded sample data.
  ...seededUserPatterns.flatMap(({ name, category, creatorName }) => [name, category, creatorName]),
]);

// One key: a key name, a letter or function key, or a key that is a symbol.
const KEY = String.raw`(?:Space|Enter|Shift|Numpad|F\d{1,2}|[A-Z]|[-+=[\]←↑→↓])`;

/**
 * Matches text that is nothing but keys, such as `W / A / S / D` or `X / Shift+= / Numpad +` in
 * the keyboard shortcuts dialog: keys that are pressed together are joined with `+`, and
 * alternatives are separated with `/`.
 */
const KEY_COMBINATION = new RegExp(String.raw`^\s*${KEY}(?:(?:\s*[/+]\s*|\s+)${KEY})*\s*$`);

/**
 * The text the pseudo-locale pass accepts as English because it is catalog content, sample data
 * or a code, not interface text: pattern names, categories and tags, the demo patterns and
 * people, rule notation such as `B3/S23` or `S0-1`, keyboard key names and color codes. Longer
 * texts come first so a name is removed whole before its own words are.
 */
export const CATALOG_CONTENT: RegExp[] = [
  ...[...CONTENT_TEXT].sort((first, second) => second.length - first.length).map(wholeText),
  // Rule notation is a code that people compare across languages: whole rules such as `B3/S23`,
  // and the rules panel's notation for one rule, such as `B3` or `S0-1`.
  /\b[BS]\d+(?:-\d+)?\b/,
  // Key names stay as typed in every language, like the catalogs' `…Hotkey` keys, which the
  // pseudo-locales leave as typed too.
  KEY_COMBINATION,
  // The Play page's color leaderboard labels each color by its code.
  /#[0-9a-f]{3,8}\b/i,
];
