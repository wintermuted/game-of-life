import { describe, expect, test } from 'vitest';
import { shortcutLetter } from './shortcutLetter';

describe('shortcutLetter', () => {
  test('uses the typed Latin letter, in either case, wherever the layout puts it', () => {
    expect(shortcutLetter({ key: 'e', code: 'KeyE' })).toBe('e');
    expect(shortcutLetter({ key: 'E', code: 'KeyE' })).toBe('e');
    // AZERTY types A on the key a US layout labels Q.
    expect(shortcutLetter({ key: 'a', code: 'KeyQ' })).toBe('a');
  });

  test.each([
    // Russian and Greek keys at the positions of Q, W, E, R, A, S, D, M, X and Z on a US layout.
    ['Russian', 'йцукфывьчя'],
    ['Greek', ';ςερασδμχζ'],
    ['Russian with Shift', 'ЙЦУКФЫВЬЧЯ'],
  ])('uses the key position for %s letters', (_layout, typed) => {
    const letters = [...'qwerasdmxz'];
    expect(
      [...typed].map((key, index) =>
        shortcutLetter({ key, code: `Key${letters[index].toUpperCase()}` }),
      ),
    ).toStrictEqual(letters);
  });

  test('ignores keys that are not letters or type no single character', () => {
    expect(shortcutLetter({ key: '[', code: 'BracketLeft' })).toBeUndefined();
    expect(shortcutLetter({ key: 'ñ', code: 'Semicolon' })).toBeUndefined();
    expect(shortcutLetter({ key: 'Dead', code: 'KeyE' })).toBeUndefined();
    expect(shortcutLetter({ key: 'ArrowUp', code: 'ArrowUp' })).toBeUndefined();
  });
});
