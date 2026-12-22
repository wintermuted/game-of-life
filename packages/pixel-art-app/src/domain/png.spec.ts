import { inflateSync } from 'node:zlib';
import { parsePixelDocument } from './document';
import { insertBlankFrame } from './frames';
import { applyPixels } from './history';
import { encodePng, pngFileName } from './png';

interface DecodedPng {
  width: number;
  height: number;
  rgba: Uint8Array;
}

// Independent reference decoder (Node zlib) so the test does not trust the encoder's own code.
function decodePng(bytes: Uint8Array): DecodedPng {
  expect([...bytes.slice(0, 8)]).toStrictEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  const idat: Uint8Array[] = [];
  const types: string[] = [];
  while (offset < bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8));
    const data = bytes.slice(offset + 8, offset + 8 + length);
    types.push(type);
    if (type === 'IHDR') {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      expect([...data.slice(8)]).toStrictEqual([8, 6, 0, 0, 0]);
    }
    if (type === 'IDAT') idat.push(data);
    offset += 12 + length;
  }
  expect(types[0]).toBe('IHDR');
  expect(types[types.length - 1]).toBe('IEND');
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const rgba = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    expect(raw[y * (stride + 1)]).toBe(0);
    rgba.set(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), y * stride);
  }
  return { width, height, rgba };
}

function pixelAt(png: DecodedPng, x: number, y: number): number[] {
  const offset = (y * png.width + x) * 4;
  return [...png.rgba.slice(offset, offset + 4)];
}

// Asymmetric 3x2 fixture: a distinct color in each corner except a transparent bottom-right.
const fixture = parsePixelDocument(
  JSON.stringify({
    format: 'game-of-life.pixel-art',
    version: 1,
    id: 'fixture-0001',
    name: 'Corner Test',
    width: 3,
    height: 2,
    pixels: ['#ff0000', '#00ff00', '#0000ff', '#123456', null, null],
  }),
);

describe('PNG export', () => {
  test.each([1, 2, 4, 8] as const)(
    'encodes exact dimensions, orientation, RGB and alpha at %ix',
    (scale) => {
      const png = decodePng(encodePng(fixture, scale));
      expect([png.width, png.height]).toStrictEqual([3 * scale, 2 * scale]);
      const corner = (x: number, y: number) => pixelAt(png, x * scale, y * scale);
      const far = (x: number, y: number) =>
        pixelAt(png, x * scale + scale - 1, y * scale + scale - 1);
      expect(corner(0, 0)).toStrictEqual([255, 0, 0, 255]);
      expect(corner(1, 0)).toStrictEqual([0, 255, 0, 255]);
      expect(corner(2, 0)).toStrictEqual([0, 0, 255, 255]);
      expect(corner(0, 1)).toStrictEqual([0x12, 0x34, 0x56, 255]);
      expect(corner(1, 1)).toStrictEqual([0, 0, 0, 0]);
      expect(far(0, 0)).toStrictEqual([255, 0, 0, 255]);
      expect(far(2, 1)).toStrictEqual([0, 0, 0, 0]);
    },
  );

  test('splits large images into valid stored deflate blocks', () => {
    const big = parsePixelDocument(
      JSON.stringify({
        format: 'game-of-life.pixel-art',
        version: 1,
        id: 'fixture-0002',
        name: 'Big',
        width: 128,
        height: 128,
        pixels: Array.from({ length: 128 * 128 }, (_, index) => (index % 2 ? '#abcdef' : null)),
      }),
    );
    const png = decodePng(encodePng(big, 8));
    expect([png.width, png.height]).toStrictEqual([1024, 1024]);
    expect(pixelAt(png, 8, 0)).toStrictEqual([0xab, 0xcd, 0xef, 255]);
    expect(pixelAt(png, 1023, 1023)).toStrictEqual([0xab, 0xcd, 0xef, 255]);
    expect(pixelAt(png, 0, 1023)).toStrictEqual([0, 0, 0, 0]);
  });

  test('encodes the chosen frame of an animation', () => {
    const animated = applyPixels(insertBlankFrame(fixture, 0), 1, [
      { x: 1, y: 1, color: '#ffffff' },
    ]);
    expect(pixelAt(decodePng(encodePng(animated, 1, 0)), 1, 1)).toStrictEqual([0, 0, 0, 0]);
    const second = decodePng(encodePng(animated, 1, 1));
    expect(pixelAt(second, 1, 1)).toStrictEqual([255, 255, 255, 255]);
    expect(pixelAt(second, 0, 0)).toStrictEqual([0, 0, 0, 0]);
    expect(() => encodePng(animated, 1, 2)).toThrow(RangeError);
  });

  test('rejects unsupported scales and names files safely', () => {
    expect(() => encodePng(fixture, 3 as never)).toThrow(
      expect.objectContaining({ key: 'pngScale', values: { scales: '1, 2, 4, 8' } }),
    );
    expect(pngFileName(fixture, 4)).toBe('corner-test@4x.png');
  });
});
