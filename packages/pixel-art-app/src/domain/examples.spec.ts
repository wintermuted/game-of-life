import { EXAMPLE_DOCUMENTS } from './examples';
import { serializePixelDocument, parsePixelDocument } from './document';

describe('example gallery documents', () => {
  test('ships fourteen distinct, valid examples', () => {
    expect(EXAMPLE_DOCUMENTS).toHaveLength(14);
    expect(new Set(EXAMPLE_DOCUMENTS.map((example) => example.id)).size).toBe(14);
    expect(new Set(EXAMPLE_DOCUMENTS.map((example) => example.name)).size).toBe(14);
    for (const example of EXAMPLE_DOCUMENTS) {
      expect(parsePixelDocument(serializePixelDocument(example))).toStrictEqual(example);
      for (const { pixels } of example.frames) {
        expect(pixels).toHaveLength(example.width * example.height);
        expect(pixels.some((pixel) => pixel !== null)).toBe(true);
        expect(pixels.some((pixel) => pixel === null)).toBe(true);
      }
    }
  });

  test('ships looping multi-frame JRPG sprite animations', () => {
    const animated = EXAMPLE_DOCUMENTS.filter((example) => example.frames.length > 1);
    expect(animated.map((example) => example.name)).toStrictEqual([
      'Knight idle',
      'Knight walk',
      'Knight attack',
      'Slime idle',
      'Slime hop',
      'Elliot walk',
    ]);
    for (const sprite of animated) {
      expect(sprite.plays).toBe(0);
      // GIF delays are stored in 10 ms steps, so exports keep the authored timing.
      for (const frame of sprite.frames) expect(frame.delayMs % 10).toBe(0);
    }
  });

  test('maps text rows row-major from the top-left', () => {
    const glider = EXAMPLE_DOCUMENTS.find((example) => example.id === 'example-glider');
    expect(glider).toBeDefined();
    const painted = glider?.frames[0].pixels.flatMap((pixel, index) => (pixel ? [index] : []));
    // Rows: ".....", "..g..", "...g.", ".ggg.", "....."
    expect(painted).toStrictEqual([7, 13, 16, 17, 18]);
  });
});
