/** The bracket each bracket key types on a US layout, by `KeyboardEvent.code`. */
const BRACKET_BY_CODE: Readonly<Record<string, '[' | ']'>> = {
  BracketLeft: '[',
  BracketRight: ']',
};

/**
 * Returns the bracket a key press stands for in a `[` or `]` shortcut.
 *
 * Uses the typed character when it is a bracket, so layouts that type brackets on other keys,
 * such as German with AltGr, keep them. Otherwise it uses the key's position, so on a layout
 * that types something else there, such as Russian, the key a US layout labels with the bracket
 * still works. A typed Latin letter is left to letter shortcuts.
 *
 * @returns The bracket, or `undefined` when the press isn't a bracket key, types a Latin letter,
 * or types no single character, such as a dead key.
 */
export function shortcutBracket(event: Pick<KeyboardEvent, 'key' | 'code'>): '[' | ']' | undefined {
  if (event.key === '[' || event.key === ']') return event.key;
  if ([...event.key].length !== 1 || /^[a-z]$/i.test(event.key)) return undefined;
  return BRACKET_BY_CODE[event.code];
}
