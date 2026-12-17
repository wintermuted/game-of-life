import { PixelImage, createPixelDocument } from './document';
import { insertBlankFrame, setFrameDelay, setPlays } from './frames';
import { applyPixels } from './history';
import {
  documentGifFrames,
  encodeGif,
  gifDelayUnits,
  gifFileName,
  GifEncodeError,
  GifTooLargeError,
  sequenceGifFrames,
} from './gif';

interface DecodedFrame {
  delayUnits: number;
  disposal: number;
  transparentIndex: number | null;
  width: number;
  height: number;
  indices: number[];
}

interface DecodedGif {
  width: number;
  height: number;
  palette: string[];
  loopCount: number | null;
  frames: DecodedFrame[];
}

// Independent reference LZW decoder so the tests do not trust the encoder's own code.
function lzwDecode(data: number[], minCodeSize: number, pixelCount: number): number[] {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let dictionary: number[][] = [];
  const reset = (): void => {
    dictionary = Array.from({ length: clearCode + 2 }, (_, code) => [code]);
    codeSize = minCodeSize + 1;
  };
  reset();
  const output: number[] = [];
  let previous: number[] | null = null;
  let bitOffset = 0;
  while (bitOffset + codeSize <= data.length * 8) {
    let code = 0;
    for (let bit = 0; bit < codeSize; bit++, bitOffset++)
      code |= ((data[bitOffset >> 3] >> (bitOffset & 7)) & 1) << bit;
    if (code === clearCode) {
      reset();
      previous = null;
      continue;
    }
    if (code === endCode) break;
    let entry: number[];
    if (code < dictionary.length) entry = dictionary[code];
    else if (previous && code === dictionary.length) entry = [...previous, previous[0]];
    else throw new Error(`invalid LZW code ${code}`);
    if (previous && dictionary.length < 4096) dictionary.push([...previous, entry[0]]);
    output.push(...entry);
    previous = entry;
    if (dictionary.length === 1 << codeSize && codeSize < 12) codeSize++;
  }
  expect(output).toHaveLength(pixelCount);
  return output;
}

function decodeGif(bytes: Uint8Array): DecodedGif {
  const ascii = (start: number, length: number): string =>
    String.fromCharCode(...bytes.slice(start, start + length));
  const u16 = (offset: number): number => bytes[offset] | (bytes[offset + 1] << 8);
  expect(ascii(0, 6)).toBe('GIF89a');
  const width = u16(6);
  const height = u16(8);
  const packed = bytes[10];
  expect(packed & 0x80).toBe(0x80);
  const tableSize = 1 << ((packed & 0x07) + 1);
  const palette: string[] = [];
  let offset = 13;
  for (let index = 0; index < tableSize; index++, offset += 3)
    palette.push(
      `#${[...bytes.slice(offset, offset + 3)].map((value) => value.toString(16).padStart(2, '0')).join('')}`,
    );
  const readSubBlocks = (): number[] => {
    const data: number[] = [];
    while (bytes[offset] !== 0) {
      data.push(...bytes.slice(offset + 1, offset + 1 + bytes[offset]));
      offset += bytes[offset] + 1;
    }
    offset++;
    return data;
  };
  let loopCount: number | null = null;
  let pending: Omit<DecodedFrame, 'width' | 'height' | 'indices'> | null = null;
  const frames: DecodedFrame[] = [];
  while (bytes[offset] !== 0x3b) {
    if (bytes[offset] === 0x21 && bytes[offset + 1] === 0xff) {
      expect(ascii(offset + 3, 11)).toBe('NETSCAPE2.0');
      offset += 14;
      loopCount = u16(offset + 2);
      readSubBlocks();
    } else if (bytes[offset] === 0x21 && bytes[offset + 1] === 0xf9) {
      const flags = bytes[offset + 3];
      pending = {
        disposal: (flags >> 2) & 0x07,
        delayUnits: u16(offset + 4),
        transparentIndex: flags & 1 ? bytes[offset + 6] : null,
      };
      offset += 8;
    } else if (bytes[offset] === 0x2c) {
      const frameWidth = u16(offset + 5);
      const frameHeight = u16(offset + 7);
      expect(bytes[offset + 9]).toBe(0);
      const minCodeSize = bytes[offset + 10];
      offset += 11;
      const indices = lzwDecode(readSubBlocks(), minCodeSize, frameWidth * frameHeight);
      expect(pending).not.toBeNull();
      frames.push({ ...pending!, width: frameWidth, height: frameHeight, indices });
      pending = null;
    } else throw new Error(`unexpected block 0x${bytes[offset].toString(16)}`);
  }
  expect(offset).toBe(bytes.length - 1);
  return { width, height, palette, loopCount, frames };
}

function artwork(
  _id: string,
  width: number,
  height: number,
  pixels: (string | null)[],
): PixelImage {
  return { width, height, pixels };
}

function colorsOf(gif: DecodedGif, frame: number): (string | null)[] {
  const { indices, transparentIndex } = gif.frames[frame];
  return indices.map((index) => (index === transparentIndex ? null : gif.palette[index]));
}

const first = artwork('frame-0001', 3, 2, ['#ff0000', '#00ff00', '#0000ff', '#123456', null, null]);
const second = artwork('frame-0002', 3, 2, [
  null,
  '#ff0000',
  null,
  '#00ff00',
  '#00ff00',
  '#abcdef',
]);

describe('GIF export', () => {
  test('encodes a looping animation with shared palette, delays and transparency', () => {
    const gif = decodeGif(
      encodeGif([
        { image: first, delayMs: 100 },
        { image: second, delayMs: 250 },
      ]),
    );
    expect([gif.width, gif.height]).toStrictEqual([3, 2]);
    expect(gif.palette).toHaveLength(8);
    expect(gif.loopCount).toBe(0);
    expect(gif.frames.map((frame) => frame.delayUnits)).toStrictEqual([10, 25]);
    expect(gif.frames.every((frame) => frame.transparentIndex === 0 && frame.disposal === 2)).toBe(
      true,
    );
    expect(colorsOf(gif, 0)).toStrictEqual(first.pixels);
    expect(colorsOf(gif, 1)).toStrictEqual(second.pixels);
  });

  test.each([2, 8] as const)('scales every frame by %ix with nearest-neighbour pixels', (scale) => {
    const gif = decodeGif(encodeGif([{ image: first, delayMs: 100 }], { scale }));
    expect([gif.width, gif.height]).toStrictEqual([3 * scale, 2 * scale]);
    const colors = colorsOf(gif, 0);
    const at = (x: number, y: number): string | null => colors[y * 3 * scale + x];
    expect(at(0, 0)).toBe('#ff0000');
    expect(at(scale - 1, scale - 1)).toBe('#ff0000');
    expect(at(3 * scale - 1, 0)).toBe('#0000ff');
    expect(at(3 * scale - 1, 2 * scale - 1)).toBeNull();
  });

  test('omits the loop block when playing once and stores extra repeats otherwise', () => {
    expect(
      decodeGif(encodeGif([{ image: first, delayMs: 100 }], { plays: 1 })).loopCount,
    ).toBeNull();
    expect(decodeGif(encodeGif([{ image: first, delayMs: 100 }], { plays: 3 })).loopCount).toBe(2);
  });

  test('round-trips large noisy frames through dictionary resets', () => {
    const colors = Array.from(
      { length: 200 },
      (_, index) => `#${(index * 977 + 4096).toString(16).padStart(6, '0').slice(-6)}`,
    );
    let seed = 7;
    const pixels = Array.from({ length: 128 * 128 }, () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      const pick = seed % 220;
      return pick < 200 ? colors[pick] : null;
    });
    const noisy = artwork('noisy-0001', 128, 128, pixels);
    const gif = decodeGif(encodeGif([{ image: noisy, delayMs: 50 }], { scale: 2 }));
    const decoded = colorsOf(gif, 0);
    expect(decoded[0]).toBe(pixels[0]);
    expect(decoded[256 * 255 + 255]).toBe(pixels[128 * 128 - 1]);
    for (let y = 0; y < 128; y += 17)
      for (let x = 0; x < 128; x += 13)
        expect(decoded[y * 2 * 256 + x * 2]).toBe(pixels[y * 128 + x]);
  });

  test('stops encoding once the output passes maxBytes', () => {
    const frames = Array.from({ length: 20 }, () => ({ image: first, delayMs: 100 }));
    const full = encodeGif(frames, { scale: 8 });
    expect(encodeGif(frames, { scale: 8, maxBytes: full.length })).toStrictEqual(full);
    expect(() => encodeGif(frames, { scale: 8, maxBytes: full.length - 10 })).toThrow(
      GifTooLargeError,
    );
  });

  test('rounds delays to 10 ms units with a 20 ms minimum', () => {
    expect(gifDelayUnits(0)).toBe(2);
    expect(gifDelayUnits(84)).toBe(8);
    expect(gifDelayUnits(85)).toBe(9);
    expect(() => gifDelayUnits(-1)).toThrow(GifEncodeError);
  });

  test('rejects unsupported input with clear errors', () => {
    const tall = artwork('frame-tall', 2, 3, new Array(6).fill('#ffffff'));
    expect(() => encodeGif([])).toThrow(/at least one frame/);
    expect(() =>
      encodeGif([
        { image: first, delayMs: 100 },
        { image: tall, delayMs: 100 },
      ]),
    ).toThrow(/same width and height/);
    const rainbow = artwork(
      'rainbow-01',
      16,
      16,
      Array.from({ length: 256 }, (_, index) => `#0000${index.toString(16).padStart(2, '0')}`),
    );
    expect(() => encodeGif([{ image: rainbow, delayMs: 100 }])).toThrow(/at most 255 colors/);
    expect(() => encodeGif([{ image: first, delayMs: 100 }], { scale: 3 as never })).toThrow(
      /scale/,
    );
    expect(() => encodeGif([{ image: first, delayMs: 100 }], { plays: -1 })).toThrow(/Plays/);
  });

  test('exports every frame of an artwork with its own delay, and sequences with one delay', () => {
    const base = createPixelDocument({ id: 'blink-0001', name: 'Blink', width: 3, height: 2 });
    let document = applyPixels(base, 0, [{ x: 0, y: 0, color: '#ff0000' }]);
    document = setFrameDelay(insertBlankFrame(document, 0), 1, 300);
    document = setPlays(applyPixels(document, 1, [{ x: 2, y: 1, color: '#00ff00' }]), 2);
    const frames = documentGifFrames(document);
    expect(frames.map((frame) => frame.delayMs)).toStrictEqual([100, 300]);
    const gif = decodeGif(encodeGif(frames, { plays: document.plays }));
    expect(gif.loopCount).toBe(1);
    expect(gif.frames.map((frame) => frame.delayUnits)).toStrictEqual([10, 30]);
    expect(colorsOf(gif, 0)).toStrictEqual(document.frames[0].pixels);
    expect(colorsOf(gif, 1)).toStrictEqual(document.frames[1].pixels);
    const sequence = sequenceGifFrames([document, base], 40);
    expect(sequence.map((frame) => frame.delayMs)).toStrictEqual([40, 40, 40]);
    expect(sequence[2].image.pixels).toStrictEqual(base.frames[0].pixels);
  });

  test('names files safely', () => {
    expect(gifFileName('Walk Cycle!', 4)).toBe('walk-cycle@4x.gif');
    expect(gifFileName('***', 1)).toBe('pixel-art@1x.gif');
  });
});
