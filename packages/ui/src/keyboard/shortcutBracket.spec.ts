import { describe, expect, test } from 'vitest';
import { shortcutBracket } from './shortcutBracket';

describe('shortcutBracket', () => {
  test('uses the typed bracket wherever the layout puts it', () => {
    expect(shortcutBracket({ key: '[', code: 'BracketLeft' })).toBe('[');
    expect(shortcutBracket({ key: ']', code: 'BracketRight' })).toBe(']');
    // German types [ and ] with AltGr on the keys a US layout labels 8 and 9.
    expect(shortcutBracket({ key: '[', code: 'Digit8' })).toBe('[');
    expect(shortcutBracket({ key: ']', code: 'Digit9' })).toBe(']');
  });

  test.each([
    ['Russian', 'х', 'ъ'],
    ['Russian with Shift', 'Х', 'Ъ'],
    ['German', 'ü', '+'],
  ])('uses the key position for the keys a %s layout types there', (_layout, left, right) => {
    expect(shortcutBracket({ key: left, code: 'BracketLeft' })).toBe('[');
    expect(shortcutBracket({ key: right, code: 'BracketRight' })).toBe(']');
  });

  test('ignores other keys, Latin letters and keys that type no single character', () => {
    expect(shortcutBracket({ key: 'r', code: 'KeyR' })).toBeUndefined();
    expect(shortcutBracket({ key: 'ж', code: 'Semicolon' })).toBeUndefined();
    expect(shortcutBracket({ key: 'a', code: 'BracketLeft' })).toBeUndefined();
    expect(shortcutBracket({ key: 'Dead', code: 'BracketLeft' })).toBeUndefined();
  });
});
