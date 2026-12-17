import { EXAMPLE_DOCUMENTS } from './examples';
import { serializePixelDocument, parsePixelDocument } from './document';

describe('example gallery documents', () => {
  test('ships eight distinct, valid examples', () => {
    expect(EXAMPLE_DOCUMENTS).toHaveLength(8);
    expect(new Set(EXAMPLE_DOCUMENTS.map((example) => example.id)).size).toBe(8);
    expect(new Set(EXAMPLE_DOCUMENTS.map((example) => example.name)).size).toBe(8);
    for (const example of EXAMPLE_DOCUMENTS) {
      expect(parsePixelDocument(serializePixelDocument(example))).toStrictEqual(example);
      expect(example.frames).toHaveLength(1);
      const { pixels } = example.frames[0];
      expect(pixels).toHaveLength(example.width * example.height);
      expect(pixels.some((pixel) => pixel !== null)).toBe(true);
      expect(pixels.some((pixel) => pixel === null)).toBe(true);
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
