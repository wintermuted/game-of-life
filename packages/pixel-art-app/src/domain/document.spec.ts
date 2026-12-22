import {
  DEFAULT_DIMENSION,
  DEFAULT_FRAME_DELAY_MS,
  MAX_FRAMES,
  PIXEL_DOCUMENT_FORMAT,
  PIXEL_DOCUMENT_VERSION,
  createPixelDocument,
  frameImage,
  getPixel,
  PixelDocument,
  PixelDocumentError,
  assertPixelDocument,
  parsePixelDocument,
  serializePixelDocument,
  toStoredDocument,
  validatePixelDocument,
  withIdentity,
  MAX_DOCUMENT_JSON_LENGTH,
} from './document';
import { MAX_PALETTE } from './documentChecks';
import {
  MAX_DIMENSION,
  MAX_DOCUMENT_PIXELS,
  MAX_FRAME_DELAY_MS,
  MAX_PLAYS,
  MIN_DIMENSION,
} from './documentLimits';

const ID = 'doc-00000001';
const PIXEL_0 = { field: 'pixels[0]' };
const FRAME_COUNT = { field: 'frames', min: 1, max: MAX_FRAMES };

// A 128 x 128 document whose frames use a different color for every pixel.
function rainbow(frames: number): PixelDocument {
  const document = createPixelDocument({ id: ID, name: 'Rainbow', width: 128, height: 128 });
  const size = document.width * document.height;
  return {
    ...document,
    frames: Array.from({ length: frames }, (_, frame) => ({
      delayMs: 100,
      pixels: Array.from(
        { length: size },
        (_, index) => `#${(frame * size + index).toString(16).padStart(6, '0')}`,
      ),
    })),
  };
}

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
    ['non-objects', [], 'docNotObject', {}],
    ['unknown fields', legacy({ extra: 1 }), 'docUnknownField', { field: 'extra' }],
    [
      'wrong format',
      legacy({ format: 'other' }),
      'docFormat',
      { field: 'format', expected: PIXEL_DOCUMENT_FORMAT },
    ],
    [
      'future versions',
      legacy({ version: 3 }),
      'docVersion',
      { field: 'version', legacy: 1, current: 2 },
    ],
    ['bad ids', legacy({ id: '../etc' }), 'docId', { field: 'id', min: 8, max: 64 }],
    ['non-string names', legacy({ name: 7 }), 'docNameType', { field: 'name' }],
    ['empty names', legacy({ name: '' }), 'docNameLength', { field: 'name', min: 1, max: 80 }],
    ['padded names', legacy({ name: ' a' }), 'docNameSpacing', { field: 'name' }],
    ['control characters', legacy({ name: 'a\u0007' }), 'docNameControl', { field: 'name' }],
    [
      'oversized dimensions',
      legacy({ width: 129, pixels: [] }),
      'docInteger',
      { field: 'width', min: MIN_DIMENSION, max: MAX_DIMENSION },
    ],
    ['non-array pixels', legacy({ pixels: 'red' }), 'docPixelsArray', { field: 'pixels' }],
    [
      'pixel count mismatch',
      legacy({ pixels: ['#ff0000'] }),
      'docPixelsLength',
      { field: 'pixels', count: 2 },
    ],
    ['uppercase colors', legacy({ pixels: ['#FF0000', null] }), 'docPixelColor', PIXEL_0],
    ['alpha colors', legacy({ pixels: ['#ff000080', null] }), 'docPixelColor', PIXEL_0],
    [
      'sparse arrays',
      legacy({ pixels: Object.assign(new Array(2), { 1: null }) }),
      'docPixelColor',
      PIXEL_0,
    ],
    [
      'v1 pixels in v2',
      animated({ pixels: ['#ff0000', null] }),
      'docUnknownField',
      { field: 'pixels' },
    ],
    ['no frames', animated({ frames: [] }), 'docFrameCount', FRAME_COUNT],
    [
      'too many frames',
      animated({ frames: new Array(MAX_FRAMES + 1).fill({ pixels: [null, null], delayMs: 1 }) }),
      'docFrameCount',
      FRAME_COUNT,
    ],
    [
      'too many pixels in total',
      animated({ width: 128, height: 128, frames: new Array(17).fill({ pixels: [], delayMs: 1 }) }),
      'docFramePixels',
      { field: 'frames', max: MAX_DOCUMENT_PIXELS },
    ],
    [
      'bad plays',
      animated({ plays: -1 }),
      'docInteger',
      { field: 'plays', min: 0, max: MAX_PLAYS },
    ],
    [
      'bad delays',
      animated({ frames: [{ pixels: [null, null], delayMs: 1.5 }] }),
      'docInteger',
      { field: 'frames[0].delayMs', min: 0, max: MAX_FRAME_DELAY_MS },
    ],
    [
      'bad frame pixels',
      animated({ frames: [{ pixels: ['red', null], delayMs: 1 }] }),
      'docPixelColor',
      { field: 'frames[0].pixels[0]' },
    ],
    ['non-object frames', animated({ frames: [1] }), 'docFieldObject', { field: 'frames[0]' }],
    [
      'unknown frame fields',
      animated({ frames: [{ pixels: [null, null], delayMs: 1, x: 0 }] }),
      'docUnknownField',
      { field: 'frames[0].x' },
    ],
    [
      'pixels and rows together',
      animated({ palette: [], frames: [{ pixels: [null, null], rows: ['0000'], delayMs: 1 }] }),
      'docFrameSource',
      { field: 'frames[0]', pixels: 'pixels', rows: 'rows' },
    ],
    [
      'rows without palette',
      animated({ frames: [{ rows: ['0000'], delayMs: 1 }] }),
      'docRowsPalette',
      { field: 'frames[0].rows' },
    ],
    [
      'the wrong number of rows',
      animated({ palette: ['#ff0000'], frames: [{ rows: ['0000', '0000'], delayMs: 1 }] }),
      'docRowCount',
      { field: 'frames[0].rows', count: 1 },
    ],
    [
      'rows of the wrong length',
      animated({ palette: ['#ff0000'], frames: [{ rows: ['01'], delayMs: 1 }] }),
      'docRowDigits',
      { field: 'frames[0].rows[0]', digits: 4 },
    ],
    [
      'rows outside the palette',
      animated({ palette: ['#ff0000'], frames: [{ rows: ['0102'], delayMs: 1 }] }),
      'docRowPalette',
      { field: 'frames[0].rows[0]' },
    ],
    [
      'non-array palettes',
      animated({ palette: 'red' }),
      'docPaletteSize',
      { field: 'palette', max: MAX_PALETTE },
    ],
    [
      'bad palette colors',
      animated({ palette: ['red'] }),
      'docPaletteColors',
      { field: 'palette' },
    ],
    [
      'duplicate palette colors',
      animated({ palette: ['#ff0000', '#ff0000'] }),
      'docPaletteRepeats',
      { field: 'palette' },
    ],
    ['spritesheets with two frames', animated({ sheet: {} }), 'docSheetBitmap', {}],
  ])('rejects %s with a translatable problem', (_label, input, key, values) => {
    const result = validatePixelDocument(input);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(
        result.problems.map((problem) => ({ key: problem.key, values: problem.values })),
      ).toContainEqual({ key, values });
  });

  test('reports every problem with its English text', () => {
    const result = validatePixelDocument(legacy({ extra: 1, name: '' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems.map((problem) => problem.message)).toStrictEqual([
      'unknown field "extra"',
      'name must be 1–80 characters',
    ]);
    expect(() => assertPixelDocument(legacy({ extra: 1, name: '' }))).toThrow(
      'Invalid pixel document: unknown field "extra"; name must be 1–80 characters',
    );
  });

  test.each([
    ['non-JSON text', () => parsePixelDocument('{'), 'docNotJson', {}],
    [
      'oversized files',
      () => parsePixelDocument(' '.repeat(MAX_DOCUMENT_JSON_LENGTH + 1)),
      'docFileLength',
      { max: MAX_DOCUMENT_JSON_LENGTH },
    ],
    [
      'more colors than the stored palette holds',
      () => toStoredDocument(rainbow(5)),
      'docEditablePalette',
      { max: MAX_PALETTE },
    ],
  ])('rejects %s as an invalid document', (_label, act, key, values) => {
    let thrown: unknown;
    try {
      act();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(PixelDocumentError);
    const { problems } = thrown as PixelDocumentError;
    expect(problems.map((problem) => ({ key: problem.key, values: problem.values }))).toStrictEqual(
      [{ key, values }],
    );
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
