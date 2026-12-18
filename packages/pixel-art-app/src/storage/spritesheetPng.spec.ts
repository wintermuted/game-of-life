import { createPixelDocument, encodePng } from '../domain';
import { inspectStaticPng } from './spritesheetPng';

function staticPng(): ArrayBuffer {
  return Uint8Array.from(
    encodePng(createPixelDocument({ id: 'sheet-001', name: 'Sheet', width: 8, height: 5 })),
  ).buffer;
}

describe('spritesheet PNG preflight', () => {
  test('reads dimensions from a static PNG and rejects truncated or non-PNG bytes', () => {
    const png = staticPng();
    expect(inspectStaticPng(png)).toStrictEqual({ width: 8, height: 5 });
    expect(() => inspectStaticPng(png.slice(0, -1))).toThrow('not a valid PNG');
    expect(() => inspectStaticPng(new ArrayBuffer(16))).toThrow('not a valid PNG');
  });

  test('rejects animation and oversized headers before decode', () => {
    const png = staticPng();
    const animated = new Uint8Array(png.byteLength + 20);
    animated.set(new Uint8Array(png, 0, 33));
    const chunk = new DataView(animated.buffer, 33);
    chunk.setUint32(0, 8);
    chunk.setUint32(4, 0x6163544c);
    animated.set(new Uint8Array(png, 33), 53);
    expect(() => inspectStaticPng(animated.buffer)).toThrow('Animated PNGs are not supported');

    const header = new DataView(png);
    header.setUint32(16, 3000);
    header.setUint32(20, 2000);
    expect(() => inspectStaticPng(png)).toThrow('4,194,304 pixels total');
    expect(() => inspectStaticPng(new ArrayBuffer(8 * 1024 * 1024 + 1))).toThrow('8 MB');
  });
});
