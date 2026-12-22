import { PixelArtError } from '../i18n/PixelArtError';
import { PixelDocument, PixelImage, assertPixelDocument, frameImage } from './document';

/** The scales at which artwork can be exported, as output pixels per artwork pixel. */
export const PNG_SCALES = [1, 2, 4, 8] as const;
/** An export scale: one of {@link PNG_SCALES}. */
export type PngScale = (typeof PNG_SCALES)[number];

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const MAX_STORED_BLOCK = 65_535;
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** Returns whether a value is one of the {@link PNG_SCALES}. */
export function isPngScale(value: unknown): value is PngScale {
  return PNG_SCALES.includes(value as PngScale);
}

/** Returns the CRC-32 checksum of some bytes, as PNG chunks use. */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Returns the Adler-32 checksum of some bytes, as zlib streams end with. */
function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65_521;
    b = (b + a) % 65_521;
  }
  return ((b << 16) | a) >>> 0;
}

/** Returns the four big-endian bytes of an unsigned 32-bit number. */
function uint32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

/**
 * Wraps data in a zlib stream of uncompressed (stored) deflate blocks, which keeps the
 * encoder dependency-free and deterministic.
 */
function zlibStore(data: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(data.length / MAX_STORED_BLOCK));
  const output = new Uint8Array(2 + blocks * 5 + data.length + 4);
  output[0] = 0x78;
  output[1] = 0x01;
  let offset = 2;
  for (let block = 0; block < blocks; block++) {
    const start = block * MAX_STORED_BLOCK;
    const length = Math.min(MAX_STORED_BLOCK, data.length - start);
    output[offset++] = block === blocks - 1 ? 1 : 0;
    output[offset++] = length & 0xff;
    output[offset++] = (length >>> 8) & 0xff;
    output[offset++] = ~length & 0xff;
    output[offset++] = (~length >>> 8) & 0xff;
    output.set(data.subarray(start, start + length), offset);
    offset += length;
  }
  output.set(uint32(adler32(data)), offset);
  return output;
}

/** Builds a PNG chunk: length, four-character type, data and CRC. */
function chunk(type: string, data: Uint8Array): Uint8Array {
  const typed = new Uint8Array(4 + data.length);
  for (let index = 0; index < 4; index++) typed[index] = type.charCodeAt(index);
  typed.set(data, 4);
  const output = new Uint8Array(12 + data.length);
  output.set(uint32(data.length), 0);
  output.set(typed, 4);
  output.set(uint32(crc32(typed)), 8 + data.length);
  return output;
}

/**
 * Converts an image to RGBA bytes, enlarging each pixel to a `scale` by `scale` block.
 *
 * @returns Four bytes per output pixel, row by row. Transparent pixels are all zeros and
 * colored pixels are fully opaque.
 */
export function rasterizeRgba(image: PixelImage, scale: PngScale): Uint8Array {
  const width = image.width * scale;
  const height = image.height * scale;
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sourceRow = Math.floor(y / scale) * image.width;
    for (let x = 0; x < width; x++) {
      const color = image.pixels[sourceRow + Math.floor(x / scale)];
      if (!color) continue;
      const offset = (y * width + x) * 4;
      rgba[offset] = parseInt(color.slice(1, 3), 16);
      rgba[offset + 1] = parseInt(color.slice(3, 5), 16);
      rgba[offset + 2] = parseInt(color.slice(5, 7), 16);
      rgba[offset + 3] = 255;
    }
  }
  return rgba;
}

/**
 * Encodes one frame of an artwork as an uncompressed RGBA PNG file.
 *
 * @param input - The artwork. It is validated first.
 * @param scale - The output pixels per artwork pixel. Defaults to `1`.
 * @param frameIndex - The 0-based frame to encode. Defaults to `0`.
 * @returns The bytes of the PNG file.
 * @throws `PixelArtError` if `scale` is not one of {@link PNG_SCALES}.
 * @throws `RangeError` if the frame does not exist.
 */
export function encodePng(input: PixelDocument, scale: PngScale = 1, frameIndex = 0): Uint8Array {
  if (!isPngScale(scale)) throw new PixelArtError('pngScale', { scales: PNG_SCALES.join(', ') });
  const document = assertPixelDocument(input);
  const width = document.width * scale;
  const height = document.height * scale;
  const rgba = rasterizeRgba(frameImage(document, frameIndex), scale);
  const stride = width * 4;
  const filtered = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++)
    filtered.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const header = new Uint8Array([...uint32(width), ...uint32(height), 8, 6, 0, 0, 0]);
  const parts = [
    new Uint8Array(SIGNATURE),
    chunk('IHDR', header),
    chunk('IDAT', zlibStore(filtered)),
    chunk('IEND', new Uint8Array()),
  ];
  const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

/**
 * Returns a download file name for a PNG export, such as `my-sprite@4x.png`. The name is
 * slugged to lowercase letters, digits and hyphens, or `pixel-art` if nothing is left.
 */
export function pngFileName(document: Pick<PixelDocument, 'name'>, scale: PngScale): string {
  const base = document.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'pixel-art'}@${scale}x.png`;
}
