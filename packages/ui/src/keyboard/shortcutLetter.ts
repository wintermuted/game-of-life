/**
 * Returns the letter a key press stands for in a letter shortcut, in lower case.
 *
 * Uses the typed character when it is a Latin letter, so layouts such as AZERTY keep their own
 * letters. Otherwise it uses the key's position, so on a layout that types other characters
 * there, such as Russian or Greek, the key a US layout labels with the letter still works.
 *
 * @returns The letter, such as `e`, or `undefined` when the press isn't a letter key or types
 * no single character, such as a dead key.
 */
export function shortcutLetter(event: Pick<KeyboardEvent, 'key' | 'code'>): string | undefined {
  const typed = event.key.toLowerCase();
  if (/^[a-z]$/.test(typed)) return typed;
  if ([...event.key].length !== 1) return undefined;
  return /^Key([A-Z])$/.exec(event.code)?.[1].toLowerCase();
}
