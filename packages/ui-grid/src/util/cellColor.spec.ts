import { getPaletteById } from '@game-of-life/ui';
import { getCellFillColor } from './cellColor';

describe('cell rendering colors', () => {
  test('preserves stored live colors and light/dark dead-cell backgrounds after extraction', () => {
    expect(getCellFillColor('#ff0000', undefined, false)).toBe('#ff0000');
    expect(getCellFillColor('#ff0000', undefined, true)).toBe('#ff0000');
    expect(getCellFillColor(undefined)).toBe('#ebedf0');
    expect(getCellFillColor(undefined, undefined, true)).toBe('#161b22');
  });

  test("uses the palette's dead and center cell colors for the theme", () => {
    const ocean = getPaletteById('ocean');

    expect(getCellFillColor(undefined, ocean, false)).toBe('#dbeafe');
    expect(getCellFillColor(undefined, ocean, true)).toBe('#0a1628');
    expect(getCellFillColor(undefined, ocean, false, true)).toBe('#93c5fd');
    expect(getCellFillColor(undefined, ocean, true, true)).toBe('#0f2040');
    expect(getCellFillColor('#ff0000', ocean, false, true)).toBe('#ff0000');
    expect(getCellFillColor(undefined, undefined, false, true)).toBe('#ebedf0');
  });
});
