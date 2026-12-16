import {
  DEFAULT_DIMENSION,
  PIXEL_DOCUMENT_FORMAT,
  createPixelDocument,
  getPixel,
  parsePixelDocument,
  serializePixelDocument,
  validatePixelDocument,
  withIdentity,
} from './document';

const ID = 'doc-00000001';

function valid(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format: PIXEL_DOCUMENT_FORMAT,
    version: 1,
    id: ID,
    name: 'Tiny',
    width: 2,
    height: 1,
    pixels: ['#ff0000', null],
    ...overrides,
  };
}

describe('pixel document model', () => {
  test('creates a transparent 32x32 document by default and independent dimensions on request', () => {
    const square = createPixelDocument({ id: ID, name: '  Hero   sprite ' });
    expect(square.name).toBe('Hero sprite');
    expect([square.width, square.height]).toStrictEqual([DEFAULT_DIMENSION, DEFAULT_DIMENSION]);
    expect(square.pixels.every((pixel) => pixel === null)).toBe(true);
    const wide = createPixelDocument({ id: ID, name: 'Wide', width: 128, height: 1 });
    expect(wide.pixels).toHaveLength(128);
    expect(() => createPixelDocument({ id: ID, name: 'x', width: 0 })).toThrow(/width/);
    expect(() => createPixelDocument({ id: ID, name: 'x', height: 129 })).toThrow(/height/);
    expect(() => createPixelDocument({ id: ID, name: 'x', width: 2.5 })).toThrow(/width/);
  });

  test('uses zero-based top-left row-major coordinates', () => {
    const document = parsePixelDocument(
      JSON.stringify(
        valid({ width: 2, height: 2, pixels: ['#000001', '#000002', '#000003', null] }),
      ),
    );
    expect(getPixel(document, 0, 0)).toBe('#000001');
    expect(getPixel(document, 1, 0)).toBe('#000002');
    expect(getPixel(document, 0, 1)).toBe('#000003');
    expect(getPixel(document, 1, 1)).toBeNull();
    expect(getPixel(document, 2, 0)).toBeNull();
  });

  test('round-trips exact JSON with stable key order', () => {
    const document = parsePixelDocument(JSON.stringify(valid()));
    const text = serializePixelDocument(document);
    expect(Object.keys(JSON.parse(text))).toStrictEqual([
      'format',
      'version',
      'id',
      'name',
      'width',
      'height',
      'pixels',
    ]);
    expect(parsePixelDocument(text)).toStrictEqual(document);
  });

  test.each([
    ['unknown fields', valid({ extra: 1 }), /unknown field/],
    ['wrong format', valid({ format: 'other' }), /format/],
    ['future versions', valid({ version: 2 }), /version/],
    ['bad ids', valid({ id: '../etc' }), /id/],
    ['empty names', valid({ name: '' }), /name/],
    ['padded names', valid({ name: ' a' }), /whitespace/],
    ['control characters', valid({ name: 'a\u0007' }), /control/],
    ['oversized dimensions', valid({ width: 129, pixels: [] }), /width/],
    ['pixel count mismatch', valid({ pixels: ['#ff0000'] }), /entries/],
    ['uppercase colors', valid({ pixels: ['#FF0000', null] }), /pixel 0/],
    ['alpha colors', valid({ pixels: ['#ff000080', null] }), /pixel 0/],
    ['sparse arrays', valid({ pixels: Object.assign(new Array(2), { 1: null }) }), /pixel 0/],
  ])('rejects %s', (_label, input, message) => {
    const result = validatePixelDocument(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(' ')).toMatch(message);
  });

  test('rejects non-JSON and non-object input with readable errors', () => {
    expect(() => parsePixelDocument('{')).toThrow(/not valid JSON/);
    expect(validatePixelDocument([]).ok).toBe(false);
    expect(validatePixelDocument(null).ok).toBe(false);
  });

  test('reassigns identity without changing artwork', () => {
    const document = parsePixelDocument(JSON.stringify(valid()));
    const copy = withIdentity(document, 'doc-00000002', 'Copy');
    expect(copy.pixels).toStrictEqual(document.pixels);
    expect([copy.id, copy.name]).toStrictEqual(['doc-00000002', 'Copy']);
    expect(document.id).toBe(ID);
  });
});
