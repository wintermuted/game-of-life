// Playwright helper for the pseudo-locale page checks. Copy unchanged from wintermuted/corpo i18n/tools/.

import { expect, type Page } from "@playwright/test";

/** One of the two pseudo-locale codes that `pseudo-locale.ts` generates. */
export type PseudoLocale = "en-XA" | "en-Arab";

/** A live region that a third-party component fills with plain text from the app's catalog messages. */
export interface PseudoLocaleLiveRegion {
  /**
   * A CSS selector for the region, or for the elements that hold its text, such as react-select's
   * `#aria-selection, #aria-focused, #aria-results, #aria-guidance`.
   */
  selector: string;
  /** Why the app can't mark the user data in it `translate="no"`, such as the component that renders it. */
  reason: string;
}

/** Options for {@link findPseudoLocaleProblems}. */
export interface PseudoLocaleCheckOptions {
  /** The pseudo-locale the page should be showing. */
  locale: PseudoLocale;
  /**
   * Visible text that may stay unlocalized, such as a product name, sample data or a user's input.
   * Each string or pattern is removed from text before it's checked. Prefer marking such elements
   * with `translate="no"`, which the check skips. A value interpolated into an attribute or the
   * document title doesn't need an entry.
   */
  allow?: (string | RegExp)[];
  /**
   * Live regions that a third-party component fills with plain strings built from the app's catalog
   * messages, such as the announcements react-select builds from `ariaLiveMessages`. The app can't
   * mark a value in them, such as a typed query, with `translate="no"`, so in these regions the check
   * skips the values that a catalog message interpolates, as it does in attributes. The rest of the
   * text is still checked, so the component's own English fails. Each entry needs a reason.
   */
  liveRegions?: PseudoLocaleLiveRegion[];
}

/** Options for {@link expectPseudoLocalized}. */
export interface PseudoLocalizedOptions extends PseudoLocaleCheckOptions {
  /**
   * The HTTP status the route answers with, for a page that reports an error on purpose, such as
   * 404 for a page that wasn't found. Without it, any status outside 200 to 299 fails the test.
   */
  status?: number;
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
 *   `translate="no"`, including a `<title translate="no">`, and the `allow` strings and patterns, are skipped. So are values that a
 *   catalog message interpolates into an attribute, the title or one of the `liveRegions`, such as the name in
 *   `"Edit {{name}}"`, because `translate="no"` can't mark them there;
 * - any of that text has a number or date that's formatted for `en-US`, such as `1,234` or
 *   `12/20/2026`, so it doesn't follow the active locale. This needs the generator's
 *   `installPseudoFormats()`. A value that a message interpolates into an attribute, the title or a
 *   live region is reported only when all of it is such a number, date or time, such as `Dec 20, 2026`;
 * - the page scrolls sideways, with up to five elements that stick out of the viewport.
 * @param page - The Playwright page.
 * @param options - The pseudo-locale, the text that may stay unlocalized, and the live regions whose
 *   interpolated values are skipped.
 * @returns The problems. Empty when the page passes.
 * @throws `Error` if a live region has no reason.
 */
export async function findPseudoLocaleProblems(page: Page, options: PseudoLocaleCheckOptions): Promise<string[]> {
  const liveRegions = (options.liveRegions ?? []).map(({ selector, reason }) => {
    if (!reason?.trim()) throw new Error(`The live region "${selector}" needs a reason, such as the component that renders it`);
    return selector;
  });
  const allow = (options.allow ?? []).map((item) =>
    typeof item === "string"
      ? { source: item.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags: "g" }
      : { source: item.source, flags: item.flags.includes("g") ? item.flags : `${item.flags}g` },
  );
  return page.evaluate(
    ({ locale, direction, attributes, allow, liveRegions }) => {
      const problems: string[] = [];
      const html = document.documentElement;
      if (html.lang.toLowerCase() !== locale.toLowerCase()) problems.push(`<html lang> is "${html.lang}", not "${locale}"`);
      if (html.dir !== direction) problems.push(`<html dir> is "${html.dir}", not "${direction}"`);

      const patterns = allow.map(({ source, flags }) => new RegExp(source, flags));
      const withoutAllowed = (text: string) => patterns.reduce((rest, pattern) => rest.replace(pattern, ""), text);
      const quote = (text: string) => JSON.stringify(text.replace(/\s+/g, " ").trim().slice(0, 80));

      // Numbers and dates that only en-US formats like this. The pseudo-locales format as 1’234.5 (en-Arab as
      // 1 234.5) and 20.12.2026. A date without a year isn't here, because 1/2 may be a fraction.
      const usNumber = "[1-9]\\d{0,2}(?:,\\d{3})+(?:\\.\\d+)?";
      const usDate = "(?:0?[1-9]|1[0-2])/(?:0?[1-9]|[12]\\d|3[01])/(?:\\d{4}|\\d{2})";
      const usLongDate = "(?:[A-Z][a-z]+, )?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \\d{1,2}, \\d{4}";
      const usTime = "\\d{1,2}:\\d{2}(?::\\d{2})?\\s?[AP]M";
      const usText = new RegExp(`(?<![\\d.,/])(?:${usDate}|${usNumber})(?![\\d/]|,\\d)`);
      const usValue = new RegExp(`^(?:[-+]?\\p{Sc}?${usNumber}%?|(?:${usDate}|${usLongDate})(?:(?:,| at) ${usTime})?|${usTime})$`, "u");

      /** Returns what's wrong with text that isn't an interpolated value, or an empty string. */
      const textProblem = (text: string) => {
        if (/[A-Za-z]/.test(text)) return "isn't pseudo-localized";
        const match = usText.exec(text);
        return match ? `has ${quote(match[0])}, which is formatted for en-US` : "";
      };
      const visibleProblem = (text: string) => textProblem(withoutAllowed(text));
      // The generator marks each interpolated value with invisible tag characters, U+E007B before it and
      // U+E007D after it. Values can contain other messages, so this removes the innermost values first.
      const attributeProblem = (text: string) => {
        let rest = withoutAllowed(text);
        let usFormatted = "";
        for (let before = ""; before !== rest; ) {
          before = rest;
          rest = rest.replace(/\u{E007B}([^\u{E007B}\u{E007D}]*)\u{E007D}/gu, (_match, value: string) => {
            if (usValue.test(value.trim())) usFormatted ||= `has ${quote(value)}, which is formatted for en-US`;
            return "";
          });
        }
        return textProblem(rest) || usFormatted;
      };
      const describe = (element: Element) => {
        const id = element.id ? `#${element.id}` : "";
        const classes = [...element.classList].slice(0, 2).map((name) => `.${name}`).join("");
        return `${element.tagName.toLowerCase()}${id}${classes}`;
      };
      const skipped = (element: Element) => element.closest('[translate="no"], script, style, noscript, template') !== null;
      // A component renders each message in a live region as one string, so it's one text node.
      const inLiveRegion = (element: Element) => liveRegions.some((selector) => element.closest(selector) !== null);
      // Newer browsers name the options opacityProperty and visibilityProperty; older ones the others.
      const visible = (element: Element) =>
        element.checkVisibility({
          checkOpacity: true,
          checkVisibilityCSS: true,
          opacityProperty: true,
          visibilityProperty: true,
        }) && [...element.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0);

      // document.title is the first <title>. Storybook sets it to the story ID, which readers never see.
      const titleElement = document.querySelector("title");
      const titleProblem = titleElement?.closest('[translate="no"]') ? "" : attributeProblem(document.title);
      if (titleProblem) problems.push(`title ${quote(document.title)} ${titleProblem}`);

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        const text = node.textContent ?? "";
        if (!parent || !text.trim() || skipped(parent) || !visible(parent)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        if (![...range.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0)) continue;
        const problem = inLiveRegion(parent) ? attributeProblem(text) : visibleProblem(text);
        if (problem) problems.push(`text ${quote(text)} in ${describe(parent)} ${problem}`);
      }

      for (const element of document.body.querySelectorAll(attributes.map((name) => `[${name}]`).join(", "))) {
        if (skipped(element) || !visible(element)) continue;
        for (const name of attributes) {
          const value = element.getAttribute(name) ?? "";
          const problem = attributeProblem(value);
          if (problem) problems.push(`${name} ${quote(value)} on ${describe(element)} ${problem}`);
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
    { locale: options.locale, direction: DIRECTION[options.locale], attributes: ATTRIBUTES, allow, liveRegions },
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
 * problem {@link findPseudoLocaleProblems} finds. It fails before checking the page if the server
 * answers with an error status, because an error page can be pseudo-localized too.
 * @param page - The Playwright page.
 * @param route - The route. A relative route, such as `./` or `about`, is resolved against
 *   `baseURL` and keeps its path, such as Vite's `base` or a GitHub Pages subpath, so give
 *   `baseURL` a trailing slash. A route that starts with `/` starts at the origin, as in
 *   `page.goto`.
 * @param options - The pseudo-locale, the text that may stay unlocalized, the live regions whose
 *   interpolated values are skipped, the status to expect and how to wait for the page.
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
  // There's no response when only the hash changes.
  const response = await page.goto(withLanguage(route, options.locale));
  if (response && (options.status === undefined ? !response.ok() : response.status() !== options.status)) {
    throw new Error(`${response.url()} answered ${response.status()}, not ${options.status ?? "a status from 200 to 299"}, so the page wasn't checked`);
  }
  // i18next sets <html lang> once it has loaded the locale. A wrong lang is reported below.
  await page
    .locator(`html[lang="${options.locale}"]`)
    .waitFor({ state: "attached", timeout: 5_000 })
    .catch(() => undefined);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await options.ready?.(page);
  expect(await findPseudoLocaleProblems(page, options), `${route} in ${options.locale}`).toEqual([]);
}
