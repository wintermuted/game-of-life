import {
  DEFAULT_VIEW,
  ViewSettings,
  backdropColor,
  getPixelLayout,
  parseViewSettings,
} from './view';

describe('editor view settings', () => {
  test('grid lines are a 1px gap at zoom 8 and up, and hiding them keeps the stride', () => {
    expect(getPixelLayout(16, true)).toStrictEqual({ cellSize: 15, gap: 1 });
    expect(getPixelLayout(16, false)).toStrictEqual({ cellSize: 16, gap: 0 });
    expect(getPixelLayout(4, true)).toStrictEqual({ cellSize: 4, gap: 0 });
  });

  test('transparent pixels show a checkerboard, nothing, or the chosen color', () => {
    const view = (patch: Partial<ViewSettings>) => ({ ...DEFAULT_VIEW, ...patch });
    expect(backdropColor(view({}), false, 0, 0)).toBe('#ffffff');
    expect(backdropColor(view({}), false, 1, 0)).toBe('#d9dde3');
    expect(backdropColor(view({}), true, 0, 0)).toBe('#3a3f47');
    expect(backdropColor(view({ background: 'none' }), false, 0, 0)).toBeNull();
    const colored = view({ background: 'color', backgroundColor: '#87ceeb' });
    expect(backdropColor(colored, true, 0, 0)).toBe('#87ceeb');
    expect(backdropColor(colored, false, 1, 0)).toBe('#87ceeb');
  });

  test('stored settings are validated field by field', () => {
    expect(parseViewSettings(null)).toStrictEqual(DEFAULT_VIEW);
    expect(parseViewSettings('{not json')).toStrictEqual(DEFAULT_VIEW);
    expect(
      parseViewSettings(
        JSON.stringify({ background: 'color', backgroundColor: '#000000', gridLines: false }),
      ),
    ).toStrictEqual({ background: 'color', backgroundColor: '#000000', gridLines: false });
    expect(
      parseViewSettings(
        JSON.stringify({ background: 'plaid', backgroundColor: 'red', gridLines: 'no' }),
      ),
    ).toStrictEqual(DEFAULT_VIEW);
  });
});
