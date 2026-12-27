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

/** A value that a right-to-left page draws in a different order from how it reads on its own. */
export interface ReorderedValue {
  /** The value as written, without the pseudo-locale's marks. */
  value: string;
  /** The value's characters in the order they're drawn, left to right, with `|` between lines. */
  drawn: string;
  /** The same characters in the order they're drawn when each line of the value is isolated. */
  isolated: string;
  /** Where the value is: `text`, `document title`, or the attribute it's in, such as `title`. */
  in: string;
  /** The element the value is in, such as `p#status.note`. */
  element: string;
  /** The text the value is in, without the pseudo-locale's marks. */
  context: string;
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
 * - the page scrolls sideways, with up to five elements that stick out of the viewport;
 * - a container that holds the page's main content scrolls sideways, or cuts content off because its
 *   `overflow-x` is `hidden` or `clip`, with up to five boxes or text out of view. A container holds the
 *   main content if it is or contains `main` or `[role=main]`, or if it's at least 90% as wide as the
 *   viewport;
 * - in `en-Arab`, a value that's drawn in a different order from how it reads isolated, which
 *   {@link findReorderedValues} finds.
 *
 * It logs these for review with `console.log`, without failing: a container that qualifies only by its
 * width and scrolls as a strip, because it is or sits in a tablist, toolbar, listbox, menubar,
 * radiogroup or nav; a container that scrolls two-dimensional content, such as code, a table or a
 * diagram; and a container that truncates its own text with an ellipsis.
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
  const { problems, notes, reported } = await page.evaluate(
    ({ locale, direction, attributes, allow, liveRegions }) => {
      const problems: string[] = [];
      const notes: string[] = [];
      // Where each text, attribute and title problem is, as findReorderedValues describes a value's place.
      const reported: string[] = [];
      const place = (where: string, element: string, text: string) =>
        [where, element, text.replace(/[\u{E007B}\u{E007D}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, "").replace(/\s+/g, " ").trim().slice(0, 80)].join("\n");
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
      if (titleProblem) {
        problems.push(`title ${quote(document.title)} ${titleProblem}`);
        reported.push(place("document title", "html", document.title));
      }

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        const text = node.textContent ?? "";
        if (!parent || !text.trim() || skipped(parent) || !visible(parent)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        if (![...range.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0)) continue;
        const problem = inLiveRegion(parent) ? attributeProblem(text) : visibleProblem(text);
        if (problem) {
          problems.push(`text ${quote(text)} in ${describe(parent)} ${problem}`);
          reported.push(place("text", describe(parent), text));
        }
      }

      for (const element of document.body.querySelectorAll(attributes.map((name) => `[${name}]`).join(", "))) {
        if (skipped(element) || !visible(element)) continue;
        for (const name of attributes) {
          const value = element.getAttribute(name) ?? "";
          const problem = attributeProblem(value);
          if (problem) {
            problems.push(`${name} ${quote(value)} on ${describe(element)} ${problem}`);
            reported.push(place(name, describe(element), value));
          }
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

      // Apps that scroll inside their own container never make the document scroll, and a container that
      // hides its overflow cuts content off instead, so the containers that hold the main content count too.
      const styles = new Map<Element, CSSStyleDeclaration>();
      const style = (element: Element) => {
        const known = styles.get(element);
        if (known) return known;
        const computed = getComputedStyle(element);
        styles.set(element, computed);
        return computed;
      };
      const clips = (element: Element) => style(element).overflowX !== "visible";
      /** Returns the container that scrolls or clips an element's box, below the body, or null. */
      const clipper = (element: Element): Element | null => {
        for (let current: Element | null = element; current; ) {
          const { position } = style(current);
          if (position === "fixed") return null;
          // An absolutely positioned box is clipped by its containing block's ancestors, not by the boxes between.
          const next: Element | null = position === "absolute" && current instanceof HTMLElement ? current.offsetParent : current.parentElement;
          if (!next || next === document.body || next === html) return null;
          if (clips(next)) return next;
          current = next;
        }
        return null;
      };
      // Content a reader would miss: text, and boxes such as images and form fields. Decoration, such as an
      // empty box or an image with empty alt text, and content hidden from assistive technology don't count.
      const BOXES = "img:not([alt='']), svg, canvas, video, iframe, object, embed, math, input, select, textarea, progress, meter";
      const decorative = (element: Element) =>
        element.closest('[aria-hidden="true"], [inert], [role="presentation"], [role="none"]') !== null;
      const content = new Map<Element, { left: number; right: number; name: string; owner: Element; text: boolean }[]>();
      const add = (container: Element | null, item: { left: number; right: number; name: string; owner: Element; text: boolean }) => {
        if (container) content.set(container, [...(content.get(container) ?? []), item]);
      };
      for (const element of document.body.querySelectorAll(BOXES)) {
        if (element.parentElement?.closest("svg, math") || decorative(element) || !visible(element)) continue;
        const { left, right } = element.getBoundingClientRect();
        add(clipper(element), { left, right, name: describe(element), owner: element, text: false });
      }
      const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = texts.nextNode(); node; node = texts.nextNode()) {
        const parent = node.parentElement;
        const text = node.textContent ?? "";
        if (!parent || !text.trim() || parent.closest("svg, math, script, style, noscript, template") || decorative(parent) || !visible(parent)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const rects = [...range.getClientRects()].filter((rect) => rect.width > 0);
        if (!rects.length) continue;
        const left = Math.min(...rects.map((rect) => rect.left));
        const right = Math.max(...rects.map((rect) => rect.right));
        add(clips(parent) ? parent : clipper(parent), { left, right, name: `text ${quote(text)} in ${describe(parent)}`, owner: parent, text: true });
      }
      const MAIN = "main, [role=main]";
      const STRIP = "[role=tablist], [role=toolbar], [role=listbox], [role=menubar], [role=radiogroup], nav, [role=navigation]";
      const TWO_DIMENSIONAL = "pre, table, [role=table], [role=grid], [role=treegrid], svg, canvas, img, picture, video, iframe, math, [role=img], [role=application]";
      for (const container of document.body.querySelectorAll("*")) {
        if (!clips(container) || !visible(container)) continue;
        const holdsMain = container.matches(MAIN) || container.querySelector(MAIN) !== null;
        if (!holdsMain && container.getBoundingClientRect().width < 0.9 * width) continue;
        const start = container.getBoundingClientRect().left + container.clientLeft;
        const end = start + container.clientWidth;
        const out = (content.get(container) ?? []).filter((item) => item.right > end + 1 || item.left < start - 1);
        const boxes = new Set(out.filter((item) => !item.text).map((item) => item.owner));
        const shown = out.filter((item) => !boxes.has(item.owner) || !item.text);
        const examples = shown.slice(0, 5).map((item) => item.name).join(", ");
        const by = container.scrollWidth - container.clientWidth;
        const { overflowX, textOverflow } = style(container);
        if (overflowX === "hidden" || overflowX === "clip") {
          if (!shown.length) continue;
          if (textOverflow === "ellipsis" && shown.every((item) => item.text && item.owner === container)) {
            notes.push(`${describe(container)} truncates its text with an ellipsis: ${examples}`);
          } else {
            problems.push(`${describe(container)} cuts off ${by}px of its content sideways: ${examples}`);
          }
          continue;
        }
        if (by <= 1) continue;
        const message = `${describe(container)} scrolls sideways by ${by}px${examples ? `: ${examples}` : ""}`;
        const inStrip = (element: Element) => {
          const strip = element.closest(STRIP);
          return strip !== null && container.contains(strip);
        };
        const strip = container.closest(STRIP) !== null || (shown.length > 0 && shown.every((item) => inStrip(item.owner)));
        const twoDimensional =
          container.closest(TWO_DIMENSIONAL) !== null || (shown.length > 0 && shown.every((item) => item.owner.closest(TWO_DIMENSIONAL) !== null));
        if (strip && !holdsMain) notes.push(`${message}, as a strip of tabs, tools or links may`);
        else if (twoDimensional) notes.push(`${message}, around two-dimensional content, such as code, a table or a diagram`);
        else problems.push(message);
      }
      return { problems, notes, reported };
    },
    { locale: options.locale, direction: DIRECTION[options.locale], attributes: ATTRIBUTES, allow, liveRegions },
  );
  for (const note of notes) console.log(`Pseudo-locale check in ${options.locale}, to review: ${note}`);
  if (options.locale === "en-Arab") {
    const quote = (text: string) => JSON.stringify(text.replace(/\s+/g, " ").trim().slice(0, 80));
    for (const item of await findReorderedValues(page)) {
      const where =
        item.in === "text"
          ? `text ${quote(item.context)} in ${item.element}`
          : item.in === "document title"
            ? `title ${quote(item.context)}`
            : `${item.in} ${quote(item.context)} on ${item.element}`;
      // English the page didn't localize, or a number formatted for en-US, moves too, but it's reported already.
      if (reported.includes([item.in, item.element, item.context].join("\n"))) continue;
      problems.push(`${where} moves ${JSON.stringify(item.value)} to ${JSON.stringify(item.drawn)}; isolated, it reads ${JSON.stringify(item.isolated)}`);
    }
  }
  return problems;
}

/**
 * Returns the values on the page that aren't drawn as they would be on their own. Call it on a page
 * showing `en-Arab`, which leaves values bare as a real right-to-left catalog does, so a value the
 * app doesn't isolate moves as it would in Arabic, such as `#C084FC` drawn as `C084FC#`.
 * {@link findPseudoLocaleProblems} calls it in `en-Arab`.
 *
 * It compares the order in which a value's characters are drawn, a line at a time, with the order in
 * which the same line is drawn isolated, in the direction of its first strong character as U+2068
 * and `<bdi>` give it. So a left-to-right code reads left to right, and an isolated Arabic or Hebrew
 * name reads right to left. It does this for two kinds of value:
 *
 * - the values a catalog message interpolates, which the pseudo-locales mark with U+E007B before
 *   each value and U+E007D after it. A value holding translated text, such as a formatted date,
 *   has right-to-left words of its own and is skipped; the values inside it are compared.
 * - text the app writes without a message, such as a name or an email address in an element of its
 *   own. In `en-Arab` every catalog word is overridden right to left, so a text node with a letter
 *   or digit and no override or mark is the app's own.
 *
 * It looks at visible text, outside SVG, and at the `title` and `placeholder` of visible elements
 * and the document title, which the browser draws as plain text on one line in the element's
 * direction. `aria-label` isn't drawn, so it isn't checked.
 * @param page - A Playwright page showing `en-Arab`.
 * @returns The reordered values. Empty when every value reads as it does isolated.
 * @example
 * await page.goto("./?lng=en-Arab");
 * expect(await findReorderedValues(page)).toEqual([]);
 */
export function findReorderedValues(page: Page): Promise<ReorderedValue[]> {
  return page.evaluate(() => {
    const value = /\u{E007B}([^\u{E007B}\u{E007D}]*)\u{E007D}/gu;
    // Formatting characters that aren't drawn: marks, overrides, isolates and spaces.
    const invisible = /[\s\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069\u{E007B}\u{E007D}]/u;
    // The marks en-Arab puts around each translated word.
    const translated = /[\u202E\u061C]/;
    const unmarked = (text: string) => text.replace(/[\u{E007B}\u{E007D}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, "");
    const describe = (element: Element) => {
      const id = element.id ? `#${element.id}` : "";
      const classes = [...element.classList].slice(0, 2).map((name) => `.${name}`).join("");
      return `${element.tagName.toLowerCase()}${id}${classes}`;
    };
    // Text under `visibility: hidden` or `opacity: 0` still has boxes but isn't drawn, so it's skipped.
    // Newer browsers name the options opacityProperty and visibilityProperty; older ones the others.
    const visible = (element: Element) =>
      element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true });
    const reordered: ReorderedValue[] = [];

    /** Returns where each character of `text` from `start` to `end` that's drawn is drawn, in written order. */
    const boxes = (text: Text, start: number, end: number) => {
      const drawn: { at: number; char: string; rect: DOMRect }[] = [];
      for (let at = start; at < end; ) {
        const char = String.fromCodePoint(text.data.codePointAt(at) ?? 0);
        if (!invisible.test(char)) {
          const range = document.createRange();
          range.setStart(text, at);
          range.setEnd(text, at + char.length);
          const rect = [...range.getClientRects()].find((box) => box.width > 0 && box.height > 0);
          if (rect) drawn.push({ at, char, rect });
        }
        at += char.length;
      }
      return drawn;
    };
    /** Returns characters in the order they're drawn, left to right. */
    const leftToRight = (chars: { char: string; x: number }[]) =>
      [...chars]
        .sort((a, b) => a.x - b.x)
        .map(({ char }) => char)
        .join("");

    // Draws a line of a value on its own, as U+2068 or <bdi> isolates it.
    const isolatedProbe = document.createElement("div");
    isolatedProbe.dir = "auto";
    isolatedProbe.style.cssText = "position: fixed; top: 0; inset-inline-start: 0; white-space: pre; visibility: hidden;";
    // Draws a tooltip, a placeholder or the document title, as plain text in its element's direction.
    const plainProbe = isolatedProbe.cloneNode() as HTMLDivElement;
    plainProbe.removeAttribute("dir");
    document.body.append(isolatedProbe, plainProbe);

    /** Returns how `written`, at `start` in `text`, is drawn and how it's drawn isolated, or nothing when they match. */
    const misdrawn = (text: Text, start: number, written: string) => {
      const lines: { at: number; char: string; x: number }[][] = [];
      let bottom = -Infinity;
      for (const { at, char, rect } of boxes(text, start, start + written.length)) {
        if (rect.top + rect.height / 2 > bottom) lines.push([]);
        bottom = Math.max(bottom, rect.bottom);
        lines.at(-1)?.push({ at, char, x: rect.left + rect.width / 2 });
      }
      const drawn: string[] = [];
      const isolated: string[] = [];
      for (const line of lines) {
        const first = line[0];
        const last = line.at(-1);
        if (!first || !last) continue;
        isolatedProbe.style.font = getComputedStyle(text.parentElement ?? document.body).font;
        isolatedProbe.textContent = text.data.slice(first.at, last.at + last.char.length);
        const probe = isolatedProbe.firstChild as Text;
        const alone = new Map(boxes(probe, 0, probe.data.length).map(({ at, rect }) => [at + first.at, rect.left + rect.width / 2]));
        const both = line.filter(({ at }) => alone.has(at));
        drawn.push(leftToRight(both));
        isolated.push(leftToRight(both.map(({ at, char }) => ({ char, x: alone.get(at) ?? 0 }))));
      }
      return drawn.join("|") === isolated.join("|") ? undefined : { drawn: drawn.join("|"), isolated: isolated.join("|") };
    };

    const compare = (text: Text, where: string, element: Element) => {
      const context = unmarked(text.data).replace(/\s+/g, " ").trim().slice(0, 80);
      const name = element === document.documentElement ? "html" : describe(element);
      if (!text.data.includes("\u{E007B}")) {
        if (translated.test(text.data) || !/[\p{L}\p{N}]/u.test(text.data)) return;
        const found = misdrawn(text, 0, text.data);
        if (found) reordered.push({ value: context, ...found, in: where, element: name, context });
        return;
      }
      for (const match of text.data.matchAll(value)) {
        const written = match[1] ?? "";
        if (translated.test(written)) continue;
        const found = misdrawn(text, (match.index ?? 0) + "\u{E007B}".length, written);
        if (found) reordered.push({ value: unmarked(written), ...found, in: where, element: name, context });
      }
    };

    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const texts: Text[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);
      for (const text of texts) {
        const parent = text.parentElement;
        if (parent && parent !== isolatedProbe && parent !== plainProbe && !parent.closest("svg") && visible(parent)) compare(text, "text", parent);
      }
      const drawPlain = (text: string, element: Element, where: string) => {
        plainProbe.dir = getComputedStyle(element).direction;
        plainProbe.style.font = getComputedStyle(element).font;
        plainProbe.textContent = text;
        if (plainProbe.firstChild) compare(plainProbe.firstChild as Text, where, element);
      };
      for (const attribute of ["title", "placeholder"]) {
        for (const element of document.body.querySelectorAll(`[${attribute}]`)) {
          if (!element.getClientRects().length || element.closest("svg") || !visible(element)) continue;
          drawPlain(element.getAttribute(attribute) ?? "", element, attribute);
        }
      }
      drawPlain(document.title, document.documentElement, "document title");
    } finally {
      isolatedProbe.remove();
      plainProbe.remove();
    }
    return reordered;
  });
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
