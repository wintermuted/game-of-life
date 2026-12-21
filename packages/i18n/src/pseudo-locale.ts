// Pseudo-locale generator for i18next catalogs. Copy unchanged from wintermuted/corpo i18n/tools/.
// It has no dependencies and uses only erasable TypeScript, so Node, Vite and Vitest all load it.

/** The pseudo-locale codes. Both use English plural rules and English `Intl` formatting. */
export const PSEUDO_LOCALES = {
  /** Accented, about 40% longer and bracketed: `[Şȧṽḗ ŀǿ]`. Left to right. */
  accented: "en-XA",
  /**
   * Right to left: each run of text is accented and wrapped in a right-to-left override, so it
   * reads backwards. `i18next.dir("en-Arab")` and `Intl.Locale` both return `rtl` for the Arabic
   * script subtag, while English stays the language for plurals, numbers and dates.
   */
  rtl: "en-Arab",
} as const;

/** One of the two pseudo-locale codes. */
export type PseudoLocale = (typeof PSEUDO_LOCALES)[keyof typeof PSEUDO_LOCALES];

/** A message catalog: nested objects whose leaves are messages. */
export type Catalog = {
  /** The message, or a nested catalog. */
  [key: string]: string | Catalog;
};

/** Options for {@link pseudoLocalizeCatalog} and {@link addPseudoLocales}. */
export interface PseudoLocalizeOptions {
  /**
   * Returns true for a key whose value must stay as it is, such as a keyboard shortcut that code
   * compares with a key press. The key is the full dotted path, such as `controls.hotkey`.
   */
  skip?: (key: string) => boolean;
}

const ACCENTED: Record<string, string> = {
  a: "ȧ", b: "ƀ", c: "ƈ", d: "ḓ", e: "ḗ", f: "ƒ", g: "ɠ", h: "ħ", i: "ī", j: "ĵ", k: "ķ", l: "ŀ", m: "ḿ",
  n: "ƞ", o: "ǿ", p: "ƥ", q: "ɋ", r: "ř", s: "ş", t: "ŧ", u: "ŭ", v: "ṽ", w: "ẇ", x: "ẋ", y: "ẏ", z: "ẑ",
  A: "Ȧ", B: "Ɓ", C: "Ƈ", D: "Ḓ", E: "Ḗ", F: "Ƒ", G: "Ɠ", H: "Ħ", I: "Ī", J: "Ĵ", K: "Ķ", L: "Ŀ", M: "Ḿ",
  N: "Ƞ", O: "Ǿ", P: "Ƥ", Q: "Ɋ", R: "Ř", S: "Ş", T: "Ŧ", U: "Ŭ", V: "Ṽ", W: "Ẇ", X: "Ẋ", Y: "Ẏ", Z: "Ẑ",
};

// Filler appended to accented messages. It has word breaks, so long messages wrap like real text.
const FILLER = "ŀǿřḗḿ īƥşŭḿ ḓǿŀǿř şīŧ ȧḿḗŧ ƈǿƞşḗƈŧḗŧŭř ȧḓīƥīşƈīƞɠ ḗŀīŧ ";
const EXPANSION = 0.4;
const RLO = "\u202E";
const PDF = "\u202C";

// Parts of a message that i18next or React reads, so they must stay unchanged: interpolation
// (`{{name}}`, `{{- html}}`, `{{value, number}}`), nesting (`$t(key)`, `$t(key, { "count": {{n}} })`),
// `<Trans>` and HTML tags (`<1>`, `</1>`, `<br/>`, `<strong>`) and HTML entities. Interpolation stops at
// the next brace, and nesting allows one level of parentheses inside, as i18next does, so a message full
// of unclosed `{{` or `$t(` takes linear time, not quadratic (CodeQL's js/polynomial-redos).
const PROTECTED = /\{\{[^{}]*\}\}|\$t\([^()]*(?:\([^()]*\)[^()]*)*\)|<\/?[A-Za-z0-9-]+(?:\s[^<>]*)?\/?>|&(?:[A-Za-z]+|#\d+|#x[\dA-Fa-f]+);/g;

/** Replaces every ASCII letter with an accented one. */
const accent = (text: string): string => text.replace(/[A-Za-z]/g, (letter) => ACCENTED[letter] ?? letter);

/** Returns `length` characters of filler that don't end in a space. */
function fill(length: number): string {
  const filler = FILLER.repeat(Math.ceil(length / FILLER.length)).slice(0, length);
  return filler.endsWith(" ") ? `${filler.slice(0, -1)}ŀ` : filler;
}

/** Splits a message into text runs and the protected parts between them. */
function split(message: string): { text: string; isProtected: boolean }[] {
  const parts: { text: string; isProtected: boolean }[] = [];
  let last = 0;
  for (const match of message.matchAll(PROTECTED)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: message.slice(last, index), isProtected: false });
    parts.push({ text: match[0], isProtected: true });
    last = index + match[0].length;
  }
  if (last < message.length) parts.push({ text: message.slice(last), isProtected: false });
  return parts;
}

/**
 * Pseudo-localizes one message, keeping its interpolation, nesting, tags and entities unchanged.
 *
 * - `en-XA`: replaces every ASCII letter with an accented one, adds filler worth 40% of the text's
 *   length (at least one character, after a space from four characters on) and wraps the result
 *   in `[` and `]`.
 * - `en-Arab`: replaces every ASCII letter with an accented one, wraps each run of text in a
 *   right-to-left override so it reads backwards, and wraps the result in `[` and `]`.
 *
 * An empty message stays empty.
 * @param message - The English message.
 * @param locale - The pseudo-locale to generate.
 * @returns The pseudo-localized message.
 * @example pseudoLocalize("Hello {{name}}", "en-XA") // "[Ħḗŀŀǿ {{name}}ŀǿ]"
 */
export function pseudoLocalize(message: string, locale: PseudoLocale): string {
  if (message === "") return message;
  const parts = split(message);
  if (locale === PSEUDO_LOCALES.rtl) {
    const body = parts
      .map(({ text, isProtected }) => (isProtected || text.trim() === "" ? text : `${RLO}${accent(text)}${PDF}`))
      .join("");
    return `[${body}]`;
  }
  const textLength = parts.reduce((length, { text, isProtected }) => length + (isProtected ? 0 : text.length), 0);
  const padding = Math.max(1, Math.round(textLength * EXPANSION));
  const filler = padding < 4 ? fill(padding) : ` ${fill(padding - 1)}`;
  const body = parts.map(({ text, isProtected }) => (isProtected ? text : accent(text))).join("");
  return `[${body}${filler}]`;
}

/**
 * Pseudo-localizes every message in a catalog, keeping its keys, including plural keys such as
 * `items_one` and `items_other`, which the pseudo-locales resolve with English plural rules.
 * @param catalog - The English catalog.
 * @param locale - The pseudo-locale to generate.
 * @param options - Keys to leave unchanged.
 * @returns A new catalog with the same keys.
 */
export function pseudoLocalizeCatalog<T extends Catalog>(
  catalog: T,
  locale: PseudoLocale,
  options: PseudoLocalizeOptions = {},
): T {
  const walk = (node: Catalog, prefix: string): Catalog =>
    Object.fromEntries(
      Object.entries(node).map(([key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value !== "string") return [key, walk(value, path)];
        return [key, options.skip?.(path) ? value : pseudoLocalize(value, locale)];
      }),
    );
  return walk(catalog, "") as T;
}

/**
 * Returns i18next resources with both pseudo-locales added, each generated from the source
 * language's namespaces. Call it only in development and test builds.
 * @param resources - i18next resources: language, then namespace, then catalog.
 * @param source - The language to generate from.
 * @param options - Keys to leave unchanged.
 * @returns A new resources object that also has `en-XA` and `en-Arab`.
 * @example
 * const resources = { en: { translation: en } };
 * i18next.init({ resources: import.meta.env.MODE === "production" ? resources : addPseudoLocales(resources) });
 */
export function addPseudoLocales<R extends Record<string, Record<string, Catalog>>>(
  resources: R,
  source = "en",
  options: PseudoLocalizeOptions = {},
): R & Record<PseudoLocale, Record<string, Catalog>> {
  const namespaces = resources[source];
  if (!namespaces) throw new Error(`The resources have no "${source}" language to generate pseudo-locales from.`);
  const generate = (locale: PseudoLocale) =>
    Object.fromEntries(
      Object.entries(namespaces).map(([namespace, catalog]) => [
        namespace,
        pseudoLocalizeCatalog(catalog, locale, options),
      ]),
    );
  return {
    ...resources,
    [PSEUDO_LOCALES.accented]: generate(PSEUDO_LOCALES.accented),
    [PSEUDO_LOCALES.rtl]: generate(PSEUDO_LOCALES.rtl),
  } as R & Record<PseudoLocale, Record<string, Catalog>>;
}
