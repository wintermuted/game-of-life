/**
 * Returns the text between U+2068 and U+2069, so it lays out on its own inside a message in either
 * direction, such as a key name or a code in a right-to-left tooltip.
 *
 * Use it for a value interpolated into a string the browser draws as plain text, such as a native
 * `title` or a CSS tooltip's `attr()`. In markup, put the value in `<bdi>` instead.
 */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}
