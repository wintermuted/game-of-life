// Pseudo-locale generator for i18next catalogs. Copy unchanged from wintermuted/corpo i18n/tools/.
// It has no dependencies and uses only erasable TypeScript, so Node, Vite and Vitest all load it.

/**
 * The pseudo-locale codes. Both use English plural rules. `Intl` formats them like US English until
 * {@link installPseudoFormats} is called.
 */
export const PSEUDO_LOCALES = {
  /** Accented, about 40% longer and bracketed: `[Şȧṽḗ ŀǿ]`. Left to right. */
  accented: "en-XA",
  /**
   * Right to left: each word is accented and written right to left, so it reads backwards, and acts
   * like an Arabic word on the numbers, punctuation and values around it. `i18next.dir("en-Arab")`
   * and `Intl.Locale` both return `rtl` for the Arabic script subtag, while English stays the
   * language for plurals.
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
// An Arabic letter mark on each side of a word makes it act as Arabic letters do: a number after it is an
// Arabic number, and the override's embedding level stays inside the word, so a value next to it isn't
// reordered with it.
const ALM = "\u061C";
const LRM = "\u200E";
const RLM = "\u200F";
// Invisible marks around each interpolated value: TAG LEFT and RIGHT CURLY BRACKET. The page check uses them
// to tell a value, such as a user's name, from catalog text. The bidirectional algorithm ignores them (bidi
// class BN), and they add no line break (line break class CM), so a value lays out as it would in a real
// catalog, which has no marks. A value the app doesn't isolate is reordered in en-Arab as it would be in Arabic.
const VALUE_START = "\u{E007B}";
const VALUE_END = "\u{E007D}";

// The locale the pseudo-locales format with. Its dates (`20.12.2026`), grouping (`1’234`) and 24-hour
// clock can't be mistaken for US English. Its decimal mark is a point, so `1,234` is always US grouping.
const FORMAT_LOCALE = "en-CH";
// Locale data groups Swiss euros as in US English, and browsers and Node disagree on the apostrophe, so
// these separators replace the locale's own. In right-to-left text, `’` splits a number and a sign moves to
// its other end, so en-Arab groups with a narrow no-break space, which keeps a number together, and puts
// left-to-right marks around signs, as Arabic with Latin digits does.
const SEPARATORS: Record<PseudoLocale, Record<string, string>> = {
  "en-XA": { group: "’", decimal: "." },
  "en-Arab": { group: "\u202F", decimal: ".", minusSign: `${LRM}-`, plusSign: `${LRM}+`, percentSign: `${LRM}%${LRM}` },
};
// After an Arabic letter, a number is an Arabic number, and a currency symbol before it moves to its other end.
// Arabic and Hebrew start a price with a right-to-left mark, which keeps the number European and the symbol in
// place, so en-Arab does too.
const CURRENCY_MARK: Record<PseudoLocale, string> = { "en-XA": "", "en-Arab": RLM };
const FORMATTERS = ["DateTimeFormat", "NumberFormat", "RelativeTimeFormat", "ListFormat", "DurationFormat", "DisplayNames"];

// Parts of a message that i18next or React reads, so their text must stay unchanged: interpolation
// (`{{name}}`, `{{- html}}`, `{{value, number}}`), nesting (`$t(key)`, `$t(key, { "count": {{n}} })`),
// `<Trans>` and HTML tags (`<1>`, `</1>`, `<br/>`, `<strong>`) and HTML entities. Interpolation stops at
// the next brace, and nesting allows one level of parentheses inside, as i18next does, so a message full
// of unclosed `{{` or `$t(` takes linear time, not quadratic (CodeQL's js/polynomial-redos).
const PROTECTED = /\{\{[^{}]*\}\}|\$t\([^()]*(?:\([^()]*\)[^()]*)*\)|<\/?[A-Za-z0-9-]+(?:\s[^<>]*)?\/?>|&(?:[A-Za-z]+|#\d+|#x[\dA-Fa-f]+);/g;

/** Replaces every ASCII letter with an accented one. */
const accent = (text: string): string => text.replace(/[A-Za-z]/g, (letter) => ACCENTED[letter] ?? letter);

/**
 * Writes each word right to left, as an Arabic word: in a right-to-left override, so it reads backwards,
 * with an Arabic letter mark on each side. Spaces, digits and punctuation stay outside, as in Arabic.
 */
const rightToLeft = (text: string): string => text.replace(/[\p{L}\p{M}]+/gu, (word) => `${ALM}${RLO}${word}${PDF}${ALM}`);

/** Returns how a pseudo-locale writes text: accented, and in `en-Arab` right to left. */
const localizeText = (locale: PseudoLocale) => (text: string): string =>
  locale === PSEUDO_LOCALES.rtl ? rightToLeft(accent(text)) : accent(text);

/** Marks an interpolation as a value, and returns any other protected part unchanged. */
const mark = (part: string): string => (part.startsWith("{{") ? `${VALUE_START}${part}${VALUE_END}` : part);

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
 * Returns whether a message ends in a value: an interpolation, or a self-closing tag that the app fills
 * in, such as `<address />`, with only closing tags after it, as in `<1>{{count}}</1>`.
 */
function endsInValue(parts: { text: string; isProtected: boolean }[]): boolean {
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index];
    if (!part?.isProtected) return false;
    if (part.text.startsWith("</")) continue;
    return part.text.startsWith("{{") || part.text.endsWith("/>");
  }
  return false;
}

/**
 * Pseudo-localizes one message, keeping its interpolation, nesting, tags and entities unchanged.
 * Each interpolation is marked with invisible tag characters (U+E007B and U+E007D), which show the
 * page check where the value starts and ends without changing how it lays out. An interpolation
 * inside a tag or nesting isn't.
 *
 * - `en-XA`: replaces every ASCII letter with an accented one, adds filler worth 40% of the text's
 *   length (at least one character) and wraps the result in `[` and `]`. The filler follows a space
 *   from four characters on, and after a value that ends the message, so the value stays a word of its
 *   own: an interpolation, as in `Page {{page}}`, or a self-closing tag that the app fills in, as in
 *   `At <address />`, even with closing tags after it.
 * - `en-Arab`: replaces every ASCII letter with an accented one, writes each word right to left,
 *   in a right-to-left override so it reads backwards with an Arabic letter mark (U+061C) on each
 *   side, and wraps the result in `[` and `]`. Spaces, digits and punctuation stay outside, as in
 *   Arabic, so a value the app doesn't isolate is reordered as it would be in an Arabic message.
 *
 * An empty message stays empty.
 * @param message - The English message.
 * @param locale - The pseudo-locale to generate.
 * @returns The pseudo-localized message.
 * @example pseudoLocalize("Hello {{name}}", "en-XA") // "[Ħḗŀŀǿ {{name}} ŀ]", with marks around {{name}}
 */
export function pseudoLocalize(message: string, locale: PseudoLocale): string {
  if (message === "") return message;
  const parts = split(message);
  if (locale === PSEUDO_LOCALES.rtl) {
    const body = parts.map(({ text, isProtected }) => (isProtected ? mark(text) : rightToLeft(accent(text)))).join("");
    return `[${body}]`;
  }
  const textLength = parts.reduce((length, { text, isProtected }) => length + (isProtected ? 0 : text.length), 0);
  const padding = Math.max(1, Math.round(textLength * EXPANSION));
  const filler = padding < 4 && !endsInValue(parts) ? fill(padding) : ` ${fill(Math.max(1, padding - 1))}`;
  const body = parts.map(({ text, isProtected }) => (isProtected ? mark(text) : accent(text))).join("");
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

/** One part of a formatted value, as `formatToParts()` returns it. */
interface FormatPart {
  /** What the part is, such as `month`, `literal` or, in a list, `element`. */
  type: string;
  /** The part's text. */
  value: string;
}

/** Returns the pseudo-locale that `locales` asks for first and the locale to format it with, or undefined. */
function formatLocale(locales: unknown): { pseudo: PseudoLocale; locale: string } | undefined {
  const tag = String((Array.isArray(locales) ? locales[0] : locales) ?? "");
  const match = /^en-(XA|Arab)(?=$|-u-)/i.exec(tag);
  if (!match) return undefined;
  const pseudo = match[1]?.toLowerCase() === "xa" ? PSEUDO_LOCALES.accented : PSEUDO_LOCALES.rtl;
  return { pseudo, locale: `${FORMAT_LOCALE}${tag.slice(match[0].length)}` };
}

/** Makes one formatter write the text it returns as the pseudo-locale does. A list's own items stay as they are. */
function localizeFormatter<T extends object>(formatter: T, locale: PseudoLocale): T {
  const methods = formatter as Record<string, unknown>;
  const text = localizeText(locale);
  const separators = SEPARATORS[locale];
  const define = (name: string, value: (...args: unknown[]) => unknown) =>
    Object.defineProperty(formatter, name, { value, configurable: true, writable: true });
  for (const [name, partsName] of [["format", "formatToParts"], ["formatRange", "formatRangeToParts"]] as const) {
    const original = methods[partsName];
    if (typeof original !== "function") continue;
    const toParts = (...args: unknown[]) => {
      const parts = (Reflect.apply(original, formatter, args) as FormatPart[]).map((part) =>
        part.type === "element" ? part : { ...part, value: separators[part.type] ?? text(part.value) },
      );
      const mark = CURRENCY_MARK[locale];
      return mark && parts.some(({ type }) => type === "currency") ? [{ type: "literal", value: mark }, ...parts] : parts;
    };
    define(partsName, toParts);
    define(name, (...args) => toParts(...args).map((part) => part.value).join(""));
  }
  const { of } = methods;
  if (typeof of === "function") {
    define("of", (code) => {
      const name: unknown = Reflect.apply(of, formatter, [code]);
      // A code without a name comes back unchanged, and code may compare the two.
      return typeof name === "string" && name !== code ? text(name) : name;
    });
  }
  return formatter;
}

/**
 * Makes `Intl` and `toLocaleString()` format dates, numbers, lists and names in `en-XA` and
 * `en-Arab` unlike US English, so the page check and a person can tell a value formatted for the
 * active locale from one hard-coded to `en-US`. They use Swiss English formats with accented letters:
 * `20 Ḓḗƈ 2026, 15:04`, `20.12.2026` and `1’234.5`. `en-Arab` also writes its words right to left,
 * groups digits with a narrow no-break space (U+202F), as in `1 234.5`, puts left-to-right marks
 * around signs, as Arabic with Latin digits does, and starts a price with a right-to-left mark, as
 * Arabic and Hebrew do, so a value formatted for it stays together in a
 * right-to-left message, as a real right-to-left locale's does.
 *
 * It replaces the global `Intl` formatters and the `toLocaleString()` methods of `Date`, `Number` and
 * `BigInt`, so it also covers i18next's formats and libraries. Every other locale formats as before,
 * and plural rules don't change. Call it once, before anything formats a value, in development and
 * test builds only. Calling it again does nothing.
 * @example
 * if (import.meta.env.MODE !== "production") installPseudoFormats();
 */
export function installPseudoFormats(): void {
  const intl = Intl as unknown as Record<string | symbol, unknown>;
  const installed = Symbol.for("wintermuted.pseudoFormats");
  if (intl[installed]) return;
  Object.defineProperty(intl, installed, { value: true });

  for (const name of FORMATTERS) {
    const original = intl[name];
    if (typeof original !== "function") continue;
    const create = (locales: unknown, build: (locales: unknown) => object): object => {
      const format = formatLocale(locales);
      return format ? localizeFormatter(build(format.locale), format.pseudo) : build(locales);
    };
    const replacement: object = new Proxy(original, {
      construct: (target, [locales, ...rest], newTarget) =>
        create(locales, (value) => Reflect.construct(target, [value, ...rest], newTarget === replacement ? target : newTarget) as object),
      apply: (target, self, [locales, ...rest]) => create(locales, (value) => Reflect.apply(target, self, [value, ...rest]) as object),
    });
    intl[name] = replacement;
  }

  for (const [prototype, names] of [
    [Date.prototype, ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]],
    [Number.prototype, ["toLocaleString"]],
    [BigInt.prototype, ["toLocaleString"]],
  ] as const) {
    for (const name of names) {
      const original = (prototype as unknown as Record<string, (...args: unknown[]) => string>)[name];
      if (!original) continue;
      Object.defineProperty(prototype, name, {
        value(this: unknown, locales?: Intl.LocalesArgument, options?: Intl.NumberFormatOptions): string {
          const format = formatLocale(locales);
          if (!format) return Reflect.apply(original, this, [locales, options]);
          // Each Date method has its own default fields. Numbers format exactly as Intl.NumberFormat does.
          return this instanceof Date
            ? localizeText(format.pseudo)(Reflect.apply(original, this, [format.locale, options]))
            : new Intl.NumberFormat(locales, options).format(this as number);
        },
        configurable: true,
        writable: true,
      });
    }
  }
}
