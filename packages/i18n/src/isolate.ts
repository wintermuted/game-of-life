// Isolates an interpolated value in plain text. Copy unchanged from wintermuted/corpo i18n/tools/.

/**
 * Returns a value between a first-strong isolate (U+2068) and a pop directional isolate (U+2069), so it
 * reads in its own direction inside a message the browser draws as plain text, such as a native
 * `title`, `document.title` or a third-party component's text. Without them, a right-to-left message
 * moves a value that starts or ends with a symbol, so `#C084FC` shows as `C084FC#`. In markup, use
 * `<bdi translate="no">` instead: the isolates stay in copied text and in an accessible name built from
 * the text, and `<bdi>` leaves both clean. An `aria-label` isn't drawn, and a value formatted with
 * `Intl` for the active language already orders itself, so neither needs it. In plain text that
 * something may turn into links, such as an email body, pass `" " + url + " "`, so the isolates don't
 * touch the URL.
 * @param value - The value to interpolate, such as a name, a code or a file name.
 * @returns The value with the isolates around it.
 * @example
 * document.title = t("project.title", { name: isolate(project.name) });
 */
export function isolate(value: string): string {
  return `\u2068${value}\u2069`;
}
