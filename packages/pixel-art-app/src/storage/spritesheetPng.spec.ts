import type { MockInstance } from 'vitest';
import { createPixelDocument, encodePng } from '../domain';
import { decodeSpritesheet, inspectStaticPng } from './spritesheetPng';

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

  describe('spritesheet PNG decoding', () => {
    const pixels: ImageData = {
      width: 8,
      height: 5,
      colorSpace: 'srgb',
      data: new Uint8ClampedArray(8 * 5 * 4),
    };

    function mockDecode(width = 8): {
      file: Blob;
      bitmap: ImageBitmap;
      drawImage: MockInstance<CanvasRenderingContext2D['drawImage']>;
      getImageData: MockInstance<CanvasRenderingContext2D['getImageData']>;
    } {
      const bytes = staticPng();
      const file = new Blob([bytes], { type: 'image/png' });
      Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes });
      const bitmap: ImageBitmap = { width, height: 5, close: vi.fn() };
      vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));
      const context = document.createElement('canvas').getContext('2d');
      if (!context) throw new Error('Expected the test canvas context');
      const drawImage = vi.spyOn(context, 'drawImage').mockImplementation(() => undefined);
      const getImageData = vi.spyOn(context, 'getImageData').mockReturnValue(pixels);
      return { file, bitmap, drawImage, getImageData };
    }

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    test('draws the decoded bitmap, returns the full pixel readback, and closes the bitmap', async () => {
      const { file, bitmap, drawImage, getImageData } = mockDecode();
      expect(await decodeSpritesheet(file)).toBe(pixels);
      expect(createImageBitmap).toHaveBeenCalledWith(file);
      expect(drawImage).toHaveBeenCalledExactlyOnceWith(bitmap, 0, 0);
      expect(getImageData).toHaveBeenCalledExactlyOnceWith(0, 0, 8, 5);
      expect(bitmap.close).toHaveBeenCalledTimes(1);
    });

    test('rejects mismatched bitmap dimensions and closes the bitmap before drawing', async () => {
      const { file, bitmap, drawImage } = mockDecode(9);
      await expect(decodeSpritesheet(file)).rejects.toThrow(
        'does not match its declared dimensions',
      );
      expect(drawImage).not.toHaveBeenCalled();
      expect(bitmap.close).toHaveBeenCalledTimes(1);
    });

    test('closes the bitmap when canvas readback throws', async () => {
      const { file, bitmap, getImageData } = mockDecode();
      const error = new Error('Canvas readback failed');
      getImageData.mockImplementation(() => {
        throw error;
      });
      await expect(decodeSpritesheet(file)).rejects.toBe(error);
      expect(bitmap.close).toHaveBeenCalledTimes(1);
    });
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
