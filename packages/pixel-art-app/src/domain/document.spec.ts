import {
  DEFAULT_DIMENSION,
  DEFAULT_FRAME_DELAY_MS,
  MAX_FRAMES,
  PIXEL_DOCUMENT_FORMAT,
  PIXEL_DOCUMENT_VERSION,
  createPixelDocument,
  frameImage,
  getPixel,
  parsePixelDocument,
  serializePixelDocument,
  toStoredDocument,
  validatePixelDocument,
  withIdentity,
} from './document';

const ID = 'doc-00000001';

function legacy(overrides: Record<string, unknown> = {}): Record<string, unknown> {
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

function animated(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format: PIXEL_DOCUMENT_FORMAT,
    version: 2,
    id: ID,
    name: 'Blink',
    width: 2,
    height: 1,
    plays: 3,
    frames: [
      { pixels: ['#ff0000', null], delayMs: 120 },
      { pixels: [null, '#00ff00'], delayMs: 80 },
    ],
    ...overrides,
  };
}

describe('pixel document model', () => {
  test('creates a transparent single-frame 32x32 document by default', () => {
    const square = createPixelDocument({ id: ID, name: '  Hero   sprite ' });
    expect(square.name).toBe('Hero sprite');
    expect(square.version).toBe(PIXEL_DOCUMENT_VERSION);
    expect([square.width, square.height]).toStrictEqual([DEFAULT_DIMENSION, DEFAULT_DIMENSION]);
    expect(square.plays).toBe(0);
    expect(square.frames).toHaveLength(1);
    expect(square.frames[0].delayMs).toBe(DEFAULT_FRAME_DELAY_MS);
    expect(square.frames[0].pixels.every((pixel) => pixel === null)).toBe(true);
    const wide = createPixelDocument({ id: ID, name: 'Wide', width: 128, height: 1 });
    expect(wide.frames[0].pixels).toHaveLength(128);
    expect(() => createPixelDocument({ id: ID, name: 'x', width: 0 })).toThrow(/width/);
    expect(() => createPixelDocument({ id: ID, name: 'x', height: 129 })).toThrow(/height/);
    expect(() => createPixelDocument({ id: ID, name: 'x', width: 2.5 })).toThrow(/width/);
  });

  test('uses zero-based top-left row-major coordinates', () => {
    const document = parsePixelDocument(
      JSON.stringify(
        legacy({ width: 2, height: 2, pixels: ['#000001', '#000002', '#000003', null] }),
      ),
    );
    const image = frameImage(document);
    expect(getPixel(image, 0, 0)).toBe('#000001');
    expect(getPixel(image, 1, 0)).toBe('#000002');
    expect(getPixel(image, 0, 1)).toBe('#000003');
    expect(getPixel(image, 1, 1)).toBeNull();
    expect(getPixel(image, 2, 0)).toBeNull();
    expect(() => frameImage(document, 1)).toThrow(RangeError);
  });

  test('migrates version 1 files to one looping frame', () => {
    const document = parsePixelDocument(JSON.stringify(legacy()));
    expect(document.version).toBe(2);
    expect(document.plays).toBe(0);
    expect(document.frames).toStrictEqual([
      { pixels: ['#ff0000', null], delayMs: DEFAULT_FRAME_DELAY_MS },
    ]);
  });

  test('stores a first-use palette with one hex row per line and stable key order', () => {
    const document = parsePixelDocument(JSON.stringify(animated()));
    const text = serializePixelDocument(document);
    const stored = JSON.parse(text);
    expect(Object.keys(stored)).toStrictEqual([
      'format',
      'version',
      'id',
      'name',
      'width',
      'height',
      'plays',
      'palette',
      'frames',
    ]);
    expect(stored.palette).toStrictEqual(['#ff0000', '#00ff00']);
    expect(stored.frames).toStrictEqual([
      { delayMs: 120, rows: ['0100'] },
      { delayMs: 80, rows: ['0002'] },
    ]);
    expect(parsePixelDocument(text)).toStrictEqual(document);
    expect(serializePixelDocument(parsePixelDocument(text))).toBe(text);
  });

  test('switches to four hex digits per pixel past 255 colors', () => {
    const pixels = Array.from(
      { length: 256 },
      (_, index) => `#0000${index.toString(16).padStart(2, '0')}`,
    );
    const document = createPixelDocument({ id: ID, name: 'Ramp', width: 256 / 2, height: 2 });
    const full = { ...document, frames: [{ pixels, delayMs: 100 }] };
    const stored = toStoredDocument(full);
    const rows = (stored.frames as { rows: string[] }[])[0].rows;
    expect(rows[0].slice(0, 8)).toBe('00010002');
    expect(rows[1].slice(-4)).toBe('0100');
    expect(parsePixelDocument(serializePixelDocument(full)).frames[0].pixels).toStrictEqual(pixels);
  });

  test.each([
    ['unknown fields', legacy({ extra: 1 }), /unknown field/],
    ['wrong format', legacy({ format: 'other' }), /format/],
    ['future versions', legacy({ version: 3 }), /version must be 1 or 2/],
    ['bad ids', legacy({ id: '../etc' }), /id/],
    ['empty names', legacy({ name: '' }), /name/],
    ['padded names', legacy({ name: ' a' }), /whitespace/],
    ['control characters', legacy({ name: 'a\u0007' }), /control/],
    ['oversized dimensions', legacy({ width: 129, pixels: [] }), /width/],
    ['pixel count mismatch', legacy({ pixels: ['#ff0000'] }), /entries/],
    ['uppercase colors', legacy({ pixels: ['#FF0000', null] }), /pixel 0/],
    ['alpha colors', legacy({ pixels: ['#ff000080', null] }), /pixel 0/],
    ['sparse arrays', legacy({ pixels: Object.assign(new Array(2), { 1: null }) }), /pixel 0/],
    ['v1 pixels in v2', animated({ pixels: ['#ff0000', null] }), /unknown field "pixels"/],
    ['no frames', animated({ frames: [] }), /1-64 frames/],
    [
      'too many frames',
      animated({ frames: new Array(MAX_FRAMES + 1).fill({ pixels: [null, null], delayMs: 1 }) }),
      /1-64 frames/,
    ],
    ['bad plays', animated({ plays: -1 }), /plays/],
    ['bad delays', animated({ frames: [{ pixels: [null, null], delayMs: 1.5 }] }), /delayMs/],
    ['bad frame pixels', animated({ frames: [{ pixels: ['red', null], delayMs: 1 }] }), /pixel 0/],
    [
      'pixels and rows together',
      animated({ palette: [], frames: [{ pixels: [null, null], rows: ['0000'], delayMs: 1 }] }),
      /exactly one/,
    ],
    ['rows without palette', animated({ frames: [{ rows: ['0000'], delayMs: 1 }] }), /palette/],
    [
      'rows of the wrong length',
      animated({ palette: ['#ff0000'], frames: [{ rows: ['01'], delayMs: 1 }] }),
      /4 lowercase hex/,
    ],
    [
      'rows outside the palette',
      animated({ palette: ['#ff0000'], frames: [{ rows: ['0102'], delayMs: 1 }] }),
      /outside the palette/,
    ],
    ['duplicate palette colors', animated({ palette: ['#ff0000', '#ff0000'] }), /repeat/],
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
    const document = parsePixelDocument(JSON.stringify(animated()));
    const copy = withIdentity(document, 'doc-00000002', 'Copy');
    expect(copy.frames).toStrictEqual(document.frames);
    expect(copy.plays).toBe(3);
    expect([copy.id, copy.name]).toStrictEqual(['doc-00000002', 'Copy']);
    expect(document.id).toBe(ID);
  });
});
