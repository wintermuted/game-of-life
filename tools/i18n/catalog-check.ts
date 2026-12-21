// Catalog check for i18next catalogs. Copy unchanged from wintermuted/corpo i18n/tools/.
// It has no dependencies and uses only erasable TypeScript. Run it from a test, which can import
// the catalogs however the repository stores them: JSON files or TypeScript modules.

import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

/** A message catalog: nested objects whose leaves are messages. */
export type Catalog = {
  /** The message, or a nested catalog. */
  [key: string]: string | Catalog;
};

/** i18next resources: language, then namespace, then catalog. */
export type Resources = Record<string, Record<string, Catalog>>;

/** A source file to scan for translation keys. */
export interface SourceFile {
  /** The path shown in problems, such as `src/App.tsx`. */
  path: string;
  /** The file's contents. */
  code: string;
}

/** A translation key that code uses. */
export interface KeyUsage {
  /** The namespace written before `:`, if any. */
  namespace?: string;
  /** The key, without its namespace. */
  key: string;
  /** Where it's used, as `path:line`. */
  location: string;
}

/** Options for {@link checkCatalogs}. */
export interface CheckCatalogsOptions {
  /** The resources to check, including the source language. */
  resources: Resources;
  /** Source files to scan for keys that code uses. Omit to check only the catalogs. */
  files?: SourceFile[];
  /** The source language. Defaults to `en`. */
  source?: string;
  /** Languages not to compare with the source, such as generated pseudo-locales. */
  ignoreLanguages?: string[];
  /** i18next's `nsSeparator`. Defaults to `:`. */
  nsSeparator?: string;
  /** i18next's `keySeparator`. Defaults to `.`. */
  keySeparator?: string;
}

const PLURAL_SUFFIX = /^(.*?)_(ordinal_)?(zero|one|two|few|many|other)$/;

/**
 * Flattens a catalog to a map from each message's key path to its message.
 * @param catalog - The catalog.
 * @param keySeparator - The separator between nested keys.
 * @returns The messages by key, such as `account.title`.
 */
export function flattenCatalog(catalog: Catalog, keySeparator = "."): Map<string, string> {
  const flat = new Map<string, string>();
  const walk = (node: Catalog, prefix: string) => {
    for (const [key, value] of Object.entries(node)) {
      const path = prefix ? `${prefix}${keySeparator}${key}` : key;
      if (typeof value === "string") flat.set(path, value);
      else walk(value, path);
    }
  };
  walk(catalog, "");
  return flat;
}

/** Returns the interpolation variables in a message, such as `name` in `Hi {{name}}`, except `count`. */
function variables(message: string): string[] {
  // `[^{}]` ends a format before the next `{{`, which keeps this linear (CodeQL's js/polynomial-redos).
  const names = [...message.matchAll(/\{\{-?\s*([\w.]+)\s*(?:,[^{}]*)?\}\}/g)].map((match) => match[1] ?? "");
  return [...new Set(names.filter((name) => name !== "count"))].sort();
}

/** Returns the plural categories a language needs for cardinal or ordinal plural keys. */
function pluralCategories(language: string, ordinal: boolean): Set<string> {
  return new Set(new Intl.PluralRules(language, { type: ordinal ? "ordinal" : "cardinal" }).resolvedOptions().pluralCategories);
}

/**
 * Compares every language's catalogs with the source language's.
 *
 * - A namespace, key or interpolation variable that the source has and a language lacks, or the
 *   other way round, is a problem.
 * - Plural keys, such as `items_one` and `items_other`, are compared by their base key. Each
 *   language must have exactly the plural forms `Intl.PluralRules` lists for it (Spanish also needs
 *   `_many`, for example), plus `_zero` where the source has it. `count` may be left out of a form.
 * @param options - The resources, the source language and the languages to skip.
 * @returns A sorted list of problems. Empty when the catalogs match.
 */
export function compareLanguages(options: Omit<CheckCatalogsOptions, "files">): string[] {
  const { resources, source = "en", ignoreLanguages = [], keySeparator = "." } = options;
  const problems: string[] = [];
  const sourceNamespaces = resources[source];
  if (!sourceNamespaces) return [`The resources have no "${source}" language.`];

  // Check the source's own plural keys against its plural rules, then every other language's.
  for (const [language, namespaces] of Object.entries(resources)) {
    if (ignoreLanguages.includes(language)) continue;
    for (const namespace of new Set([...Object.keys(sourceNamespaces), ...Object.keys(namespaces)])) {
      const where = `${language} ${namespace}`;
      const sourceCatalog = sourceNamespaces[namespace];
      const catalog = namespaces[namespace];
      if (!sourceCatalog) {
        problems.push(`${where}: namespace isn't in ${source}`);
        continue;
      }
      if (!catalog) {
        problems.push(`${where}: namespace is missing`);
        continue;
      }
      const expected = flattenCatalog(sourceCatalog, keySeparator);
      const actual = flattenCatalog(catalog, keySeparator);

      const pluralBases = new Map<string, { ordinal: boolean; zero: boolean }>();
      for (const key of expected.keys()) {
        const match = key.match(PLURAL_SUFFIX);
        if (!match) continue;
        const id = `${match[1]}_${match[2] ?? ""}`;
        const base = pluralBases.get(id) ?? { ordinal: Boolean(match[2]), zero: false };
        if (match[3] === "zero" && !match[2]) base.zero = true;
        pluralBases.set(id, base);
      }
      const expectedKeys = new Set<string>();
      for (const key of expected.keys()) if (!pluralBases.has(key.replace(PLURAL_SUFFIX, "$1_$2"))) expectedKeys.add(key);
      for (const [id, { ordinal, zero }] of pluralBases) {
        const categories = pluralCategories(language, ordinal);
        if (zero) categories.add("zero");
        for (const category of categories) expectedKeys.add(`${id}${category}`);
      }

      for (const key of [...expectedKeys].sort()) {
        if (!actual.has(key)) problems.push(`${where}: missing ${key}`);
      }
      for (const key of [...actual.keys()].sort()) {
        if (expectedKeys.has(key)) continue;
        const match = key.match(PLURAL_SUFFIX);
        problems.push(
          match && pluralBases.has(`${match[1]}_${match[2] ?? ""}`)
            ? `${where}: ${key} is a plural form ${language} doesn't use`
            : `${where}: ${key} isn't in ${source}`,
        );
      }
      if (language === source) continue;
      for (const [key, message] of actual) {
        const match = key.match(PLURAL_SUFFIX);
        const sourceMessage = expected.get(key) ?? (match ? expected.get(`${match[1]}_${match[2] ?? ""}other`) : undefined);
        if (sourceMessage === undefined) continue;
        const want = variables(sourceMessage).join(", ");
        const have = variables(message).join(", ");
        if (want !== have) problems.push(`${where}: ${key} uses {{${have}}} but ${source} uses {{${want}}}`);
      }
    }
  }
  return problems.sort();
}

/**
 * Blanks out comments, keeping line breaks so line numbers stay right. It skips over string and
 * template literals, so `"https://example.com"` isn't treated as a comment.
 */
function stripComments(code: string): string {
  let result = "";
  let quote = "";
  for (let index = 0; index < code.length; index++) {
    const char = code[index] ?? "";
    if (quote) {
      result += char;
      if (char === "\\") result += code[++index] ?? "";
      // Quoted strings can't span lines, so an apostrophe in JSX text ends at the line break.
      else if (char === quote || (char === "\n" && quote !== "`")) quote = "";
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      result += char;
    } else if (char === "/" && code[index + 1] === "/") {
      while (index < code.length && code[index] !== "\n") index++;
      result += "\n";
    } else if (char === "/" && code[index + 1] === "*") {
      const end = code.indexOf("*/", index + 2);
      const comment = code.slice(index, end === -1 ? code.length : end + 2);
      result += comment.replace(/[^\n]/g, " ");
      index += comment.length - 1;
    } else {
      result += char;
    }
  }
  return result;
}

/**
 * Finds the translation keys a source file uses with a string literal: `t("key")`,
 * `i18n.t("ns:key")`, `` t(`key`) `` without `${}`, `i18nKey="key"` and `t($ => $.a.b)`. Comments
 * are skipped. Keys built at runtime, such as `` t(`status.${code}`) `` or `t(key)`, aren't found.
 * @param file - The source file.
 * @param nsSeparator - i18next's `nsSeparator`.
 * @returns The keys, in the order they appear.
 */
export function findKeyUsages(file: SourceFile, nsSeparator = ":"): KeyUsage[] {
  const code = stripComments(file.code);
  const patterns = [
    /(?<![\w$])t\(\s*(?:"([^"\\\n]+)"|'([^'\\\n]+)'|`([^`\\$\n]+)`)/g,
    /\bi18nKey=(?:\{\s*)?(?:"([^"\\\n]+)"|'([^'\\\n]+)'|`([^`\\$\n]+)`)/g,
    /(?<![\w$])t\(\s*\$\s*=>\s*\$((?:\.[\w$]+)+)\s*[,)]/g,
  ];
  const usages: { index: number; usage: Omit<KeyUsage, "location"> }[] = [];
  for (const [patternIndex, pattern] of patterns.entries()) {
    for (const match of code.matchAll(pattern)) {
      let text = match[1] ?? match[2] ?? match[3] ?? "";
      if (patternIndex === 2) text = text.slice(1);
      const separator = nsSeparator ? text.indexOf(nsSeparator) : -1;
      const usage = separator > 0 ? { namespace: text.slice(0, separator), key: text.slice(separator + nsSeparator.length) } : { key: text };
      usages.push({ index: match.index ?? 0, usage });
    }
  }
  return usages
    .sort((a, b) => a.index - b.index)
    .map(({ index, usage }) => ({ ...usage, location: `${file.path}:${code.slice(0, index).split("\n").length}` }));
}

/** Returns the `keyPrefix` values a file passes to `useTranslation` or `getFixedT`. */
function keyPrefixes(code: string): string[] {
  return [...code.matchAll(/\bkeyPrefix\s*:\s*(?:"([^"\n]+)"|'([^'\n]+)'|`([^`$\n]+)`)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? "",
  );
}

/**
 * Checks the catalogs and the keys code uses.
 *
 * - Every language matches the source language, as {@link compareLanguages} describes.
 * - Every key that {@link findKeyUsages} finds is in the source language. A key with a namespace
 *   must be in that namespace; a key without one may be in any namespace, with or without a
 *   `keyPrefix` the same file uses. A key also counts as present when the source has its plural or
 *   context forms (`items_one`, `friend_male`) or keys under it (`returnObjects`).
 * @param options - The resources, source files and i18next separators.
 * @returns A sorted list of problems. Empty when everything matches.
 * @example
 * import en from "./locales/en";
 * import es from "./locales/es";
 * const files = await readSourceFiles("src");
 * expect(checkCatalogs({ resources: { en: { translation: en }, es: { translation: es } }, files })).toEqual([]);
 */
export function checkCatalogs(options: CheckCatalogsOptions): string[] {
  const { resources, files = [], source = "en", nsSeparator = ":", keySeparator = "." } = options;
  const problems = compareLanguages(options);
  const sourceNamespaces = resources[source] ?? {};
  const flat = Object.fromEntries(
    Object.entries(sourceNamespaces).map(([namespace, catalog]) => [namespace, [...flattenCatalog(catalog, keySeparator).keys()]]),
  );
  const has = (keys: string[], key: string) =>
    keys.some(
      (candidate) =>
        candidate === key || candidate.startsWith(`${key}_`) || candidate.startsWith(`${key}${keySeparator}`),
    );

  for (const file of files) {
    const prefixes = ["", ...keyPrefixes(file.code).map((prefix) => `${prefix}${keySeparator}`)];
    for (const { namespace, key, location } of findKeyUsages(file, nsSeparator)) {
      const namespaces = namespace ? [namespace] : Object.keys(flat);
      const found = namespaces.some((name) => prefixes.some((prefix) => has(flat[name] ?? [], `${prefix}${key}`)));
      if (!found) problems.push(`${location}: ${namespace ? `${namespace}${nsSeparator}` : ""}${key} isn't in ${source}`);
    }
  }
  return problems.sort();
}

/**
 * Reads the source files under a folder for {@link checkCatalogs}, skipping `node_modules`, build
 * output and tests.
 * @param root - The folder to read, such as `src`.
 * @param options - The folder paths are shown relative to, and the file extensions to read.
 * @returns The files, with paths relative to `options.cwd`.
 */
export async function readSourceFiles(
  root: string,
  options: { cwd?: string; extensions?: string[] } = {},
): Promise<SourceFile[]> {
  const { cwd = process.cwd(), extensions = [".ts", ".tsx", ".js", ".jsx", ".mjs"] } = options;
  const skipped = /(^|[\\/])(node_modules|dist|build|coverage)([\\/]|$)|\.(test|spec|stories)\.[jt]sx?$|\.d\.ts$/;
  const files: SourceFile[] = [];
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const shown = relative(cwd, path).replaceAll("\\", "/");
    if (skipped.test(shown) || !extensions.some((extension) => entry.name.endsWith(extension))) continue;
    files.push({ path: shown, code: await readFile(path, "utf8") });
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}
