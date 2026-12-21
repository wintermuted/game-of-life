// Playwright helper for the pseudo-locale page checks. Copy unchanged from wintermuted/corpo i18n/tools/.

import { expect, type Page } from "@playwright/test";

/** One of the two pseudo-locale codes that `pseudo-locale.ts` generates. */
export type PseudoLocale = "en-XA" | "en-Arab";

/** Options for {@link findPseudoLocaleProblems}. */
export interface PseudoLocaleCheckOptions {
  /** The pseudo-locale the page should be showing. */
  locale: PseudoLocale;
  /**
   * Visible text that may stay unlocalized, such as a product name, sample data or a user's input.
   * Each string or pattern is removed from text before it's checked. Prefer marking such elements
   * with `translate="no"`, which the check skips.
   */
  allow?: (string | RegExp)[];
}

/** Options for {@link expectPseudoLocalized}. */
export interface PseudoLocalizedOptions extends PseudoLocaleCheckOptions {
  /** Waits until the page is ready to check, after it loads and `<html lang>` changes. */
  ready?: (page: Page) => Promise<void>;
}

const DIRECTION: Record<PseudoLocale, "ltr" | "rtl"> = { "en-XA": "ltr", "en-Arab": "rtl" };
const ATTRIBUTES = [
  "alt",
  "aria-description",
  "aria-label",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
  "placeholder",
  "title",
];

/**
 * Checks the page as it is now, and returns one line for each problem:
 *
 * - `<html lang>` isn't the pseudo-locale, or `<html dir>` isn't its direction;
 * - the document title, or visible text, or a visible element's user-facing attribute such as
 *   `aria-label` or `placeholder`, has ASCII letters, so it wasn't pseudo-localized. Text inside
 *   `translate="no"`, and the `allow` strings and patterns, are skipped;
 * - the page scrolls sideways, with up to five elements that stick out of the viewport.
 * @param page - The Playwright page.
 * @param options - The pseudo-locale and the text that may stay unlocalized.
 * @returns The problems. Empty when the page passes.
 */
export async function findPseudoLocaleProblems(page: Page, options: PseudoLocaleCheckOptions): Promise<string[]> {
  const allow = (options.allow ?? []).map((item) =>
    typeof item === "string"
      ? { source: item.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags: "g" }
      : { source: item.source, flags: item.flags.includes("g") ? item.flags : `${item.flags}g` },
  );
  return page.evaluate(
    ({ locale, direction, attributes, allow }) => {
      const problems: string[] = [];
      const html = document.documentElement;
      if (html.lang.toLowerCase() !== locale.toLowerCase()) problems.push(`<html lang> is "${html.lang}", not "${locale}"`);
      if (html.dir !== direction) problems.push(`<html dir> is "${html.dir}", not "${direction}"`);

      const patterns = allow.map(({ source, flags }) => new RegExp(source, flags));
      const unlocalized = (text: string) => /[A-Za-z]/.test(patterns.reduce((rest, pattern) => rest.replace(pattern, ""), text));
      const describe = (element: Element) => {
        const id = element.id ? `#${element.id}` : "";
        const classes = [...element.classList].slice(0, 2).map((name) => `.${name}`).join("");
        return `${element.tagName.toLowerCase()}${id}${classes}`;
      };
      const quote = (text: string) => JSON.stringify(text.replace(/\s+/g, " ").trim().slice(0, 80));
      const skipped = (element: Element) => element.closest('[translate="no"], script, style, noscript, template') !== null;
      // Newer browsers name the options opacityProperty and visibilityProperty; older ones the others.
      const visible = (element: Element) =>
        element.checkVisibility({
          checkOpacity: true,
          checkVisibilityCSS: true,
          opacityProperty: true,
          visibilityProperty: true,
        }) && [...element.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0);

      if (document.title && unlocalized(document.title)) problems.push(`title ${quote(document.title)} isn't pseudo-localized`);

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        const text = node.textContent ?? "";
        if (!parent || !text.trim() || skipped(parent) || !visible(parent)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        if (![...range.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0)) continue;
        if (unlocalized(text)) problems.push(`text ${quote(text)} in ${describe(parent)} isn't pseudo-localized`);
      }

      for (const element of document.body.querySelectorAll(attributes.map((name) => `[${name}]`).join(", "))) {
        if (skipped(element) || !visible(element)) continue;
        for (const name of attributes) {
          const value = element.getAttribute(name);
          if (value?.trim() && unlocalized(value)) problems.push(`${name} ${quote(value)} on ${describe(element)} isn't pseudo-localized`);
        }
      }

      const width = html.clientWidth;
      if (html.scrollWidth > width) {
        const outside = [...document.body.querySelectorAll("*")].filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && (rect.right > width + 1 || rect.left < -1);
        });
        // Report the innermost elements, which are usually the cause.
        const innermost = outside.filter((element) => !outside.some((other) => other !== element && element.contains(other)));
        const examples = innermost.slice(0, 5).map(describe).join(", ");
        problems.push(`the page scrolls sideways by ${html.scrollWidth - width}px${examples ? `: ${examples}` : ""}`);
      }
      return problems;
    },
    { locale: options.locale, direction: DIRECTION[options.locale], attributes: ATTRIBUTES, allow },
  );
}

/**
 * Adds `lng=<locale>` to a route's query and leaves the rest as written, so `page.goto` resolves
 * a relative route against `baseURL` the way `new URL(route, baseURL)` does.
 * @param route - The route, such as `./`, `about?tab=1#top` or a full URL.
 * @param locale - The pseudo-locale to request.
 * @returns The route with `lng` set in its query.
 */
function withLanguage(route: string, locale: PseudoLocale): string {
  const hashStart = route.indexOf("#");
  const hash = hashStart === -1 ? "" : route.slice(hashStart);
  const beforeHash = hashStart === -1 ? route : route.slice(0, hashStart);
  const queryStart = beforeHash.indexOf("?");
  const path = queryStart === -1 ? beforeHash : beforeHash.slice(0, queryStart);
  const query = new URLSearchParams(queryStart === -1 ? "" : beforeHash.slice(queryStart + 1));
  query.set("lng", locale);
  return `${path}?${query.toString()}${hash}`;
}

/**
 * Loads a route in a pseudo-locale, by adding `?lng=<locale>` to it, and fails the test with every
 * problem {@link findPseudoLocaleProblems} finds.
 * @param page - The Playwright page.
 * @param route - The route. A relative route, such as `./` or `about`, is resolved against
 *   `baseURL` and keeps its path, such as Vite's `base` or a GitHub Pages subpath, so give
 *   `baseURL` a trailing slash. A route that starts with `/` starts at the origin, as in
 *   `page.goto`.
 * @param options - The pseudo-locale, the text that may stay unlocalized and how to wait for the page.
 * @example
 * for (const route of ["./", "about"]) {
 *   for (const locale of ["en-XA", "en-Arab"] as const) {
 *     test(`${route} works in ${locale}`, async ({ page }) => {
 *       await expectPseudoLocalized(page, route, { locale });
 *     });
 *   }
 * }
 */
export async function expectPseudoLocalized(page: Page, route: string, options: PseudoLocalizedOptions): Promise<void> {
  await page.goto(withLanguage(route, options.locale));
  // i18next sets <html lang> once it has loaded the locale. A wrong lang is reported below.
  await page
    .locator(`html[lang="${options.locale}"]`)
    .waitFor({ state: "attached", timeout: 5_000 })
    .catch(() => undefined);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await options.ready?.(page);
  expect(await findPseudoLocaleProblems(page, options), `${route} in ${options.locale}`).toEqual([]);
}
