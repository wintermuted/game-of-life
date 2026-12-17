import { PixelDocument, PixelImage, frameImage, isPixelColor, isValidDimension } from './document';
import { PngScale, isPngScale, PNG_SCALES } from './png';

// Palette index 0 is reserved for transparency, leaving 255 slots for opaque colors.
export const MAX_GIF_COLORS = 255;
export const MIN_GIF_DELAY_MS = 20;
export const MAX_GIF_DELAY_MS = 655_350;
export const DEFAULT_GIF_DELAY_MS = 100;
export const MAX_GIF_FRAMES = 256;

const TRANSPARENT_INDEX = 0;
const MAX_LZW_CODES = 4096;
const MAX_SUB_BLOCK = 255;
// Restore-to-background so transparent areas never show the previous frame.
const DISPOSE_TO_BACKGROUND = 2;

export interface GifFrame {
  image: PixelImage;
  delayMs: number;
}

export interface GifOptions {
  scale?: PngScale;
  // How many times the animation plays; 0 loops forever.
  plays?: number;
  // Stops encoding once the output passes this many bytes, bounding memory use.
  maxBytes?: number;
}

export class GifEncodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GifEncodeError';
  }
}

export class GifTooLargeError extends GifEncodeError {
  constructor(maxBytes: number) {
    super(`The GIF would be larger than ${maxBytes} bytes.`);
    this.name = 'GifTooLargeError';
  }
}

// GIF delays are stored in 10 ms units; browsers slow anything under 20 ms.
export function gifDelayUnits(delayMs: number): number {
  if (!Number.isFinite(delayMs) || delayMs < 0)
    throw new GifEncodeError('Frame delay must be a non-negative number of milliseconds.');
  const clamped = Math.min(MAX_GIF_DELAY_MS, Math.max(MIN_GIF_DELAY_MS, delayMs));
  return Math.round(clamped / 10);
}

class ByteWriter {
  private buffer = new Uint8Array(1024);
  private length = 0;

  get size(): number {
    return this.length;
  }

  private reserve(extra: number): void {
    if (this.length + extra <= this.buffer.length) return;
    let capacity = this.buffer.length;
    while (capacity < this.length + extra) capacity *= 2;
    const next = new Uint8Array(capacity);
    next.set(this.buffer.subarray(0, this.length));
    this.buffer = next;
  }

  byte(value: number): void {
    this.reserve(1);
    this.buffer[this.length++] = value & 0xff;
  }

  uint16(value: number): void {
    this.byte(value);
    this.byte(value >>> 8);
  }

  ascii(text: string): void {
    for (let index = 0; index < text.length; index++) this.byte(text.charCodeAt(index));
  }

  append(values: ArrayLike<number>): void {
    this.reserve(values.length);
    for (let index = 0; index < values.length; index++)
      this.buffer[this.length++] = values[index] & 0xff;
  }

  toUint8Array(): Uint8Array {
    return this.buffer.slice(0, this.length);
  }
}

function buildPalette(images: readonly PixelImage[]): Map<string, number> {
  const palette = new Map<string, number>();
  for (const image of images)
    for (const pixel of image.pixels)
      if (pixel && !palette.has(pixel)) {
        if (palette.size === MAX_GIF_COLORS)
          throw new GifEncodeError(
            `GIF supports at most ${MAX_GIF_COLORS} colors across all frames.`,
          );
        palette.set(pixel, palette.size + 1);
      }
  return palette;
}

function tableBits(colorCount: number): number {
  let bits = 1;
  while (1 << bits < colorCount) bits++;
  return bits;
}

function indexFrame(image: PixelImage, palette: Map<string, number>, scale: number): Uint8Array {
  const width = image.width * scale;
  const height = image.height * scale;
  const indices = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const sourceRow = Math.floor(y / scale) * image.width;
    for (let x = 0; x < width; x++) {
      const pixel = image.pixels[sourceRow + Math.floor(x / scale)];
      indices[y * width + x] = pixel
        ? (palette.get(pixel) ?? TRANSPARENT_INDEX)
        : TRANSPARENT_INDEX;
    }
  }
  return indices;
}

export function lzwCompress(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  const output: number[] = [];
  let buffer = 0;
  let bufferBits = 0;
  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let table = new Map<number, number>();
  const emit = (code: number): void => {
    buffer |= code << bufferBits;
    bufferBits += codeSize;
    while (bufferBits >= 8) {
      output.push(buffer & 0xff);
      buffer >>>= 8;
      bufferBits -= 8;
    }
  };
  emit(clearCode);
  let prefix = indices[0];
  for (let index = 1; index < indices.length; index++) {
    const value = indices[index];
    const key = (prefix << 8) | value;
    const known = table.get(key);
    if (known !== undefined) {
      prefix = known;
      continue;
    }
    emit(prefix);
    if (nextCode === MAX_LZW_CODES) {
      emit(clearCode);
      table = new Map();
      nextCode = endCode + 1;
      codeSize = minCodeSize + 1;
    } else {
      if (nextCode >= 1 << codeSize) codeSize++;
      table.set(key, nextCode++);
    }
    prefix = value;
  }
  emit(prefix);
  emit(endCode);
  if (bufferBits > 0) output.push(buffer & 0xff);
  return Uint8Array.from(output);
}

function writeSubBlocks(writer: ByteWriter, data: Uint8Array): void {
  for (let offset = 0; offset < data.length; offset += MAX_SUB_BLOCK) {
    const block = data.subarray(offset, offset + MAX_SUB_BLOCK);
    writer.byte(block.length);
    writer.append(block);
  }
  writer.byte(0);
}

function validImage(image: PixelImage): boolean {
  return (
    isValidDimension(image.width) &&
    isValidDimension(image.height) &&
    image.pixels.length === image.width * image.height &&
    image.pixels.every((pixel) => pixel === null || isPixelColor(pixel))
  );
}

function validateFrames(frames: readonly GifFrame[]): PixelImage[] {
  if (frames.length === 0) throw new GifEncodeError('A GIF needs at least one frame.');
  if (frames.length > MAX_GIF_FRAMES)
    throw new GifEncodeError(`A GIF supports at most ${MAX_GIF_FRAMES} frames.`);
  const images = frames.map((frame) => frame.image);
  if (!images.every(validImage))
    throw new GifEncodeError('Every GIF frame must be a valid pixel image.');
  const [{ width, height }] = images;
  if (images.some((image) => image.width !== width || image.height !== height))
    throw new GifEncodeError('Every GIF frame must have the same width and height.');
  return images;
}

// Every frame of one artwork, with its own delays.
export function documentGifFrames(document: PixelDocument): GifFrame[] {
  return document.frames.map((frame, index) => ({
    image: frameImage(document, index),
    delayMs: frame.delayMs,
  }));
}

// Every frame of several artworks in order, all with one shared delay.
export function sequenceGifFrames(
  documents: readonly PixelDocument[],
  delayMs: number,
): GifFrame[] {
  return documents.flatMap((document) =>
    documentGifFrames(document).map((frame) => ({ ...frame, delayMs })),
  );
}

export function encodeGif(frames: readonly GifFrame[], options: GifOptions = {}): Uint8Array {
  const { scale = 1, plays = 0, maxBytes = Infinity } = options;
  if (!isPngScale(scale))
    throw new GifEncodeError(`GIF scale must be one of ${PNG_SCALES.join(', ')}`);
  if (!Number.isInteger(plays) || plays < 0 || plays > 65_536)
    throw new GifEncodeError('Plays must be 0 (forever) or a whole number up to 65536.');
  const images = validateFrames(frames);
  const delays = frames.map((frame) => gifDelayUnits(frame.delayMs));
  const palette = buildPalette(images);
  const bits = tableBits(palette.size + 1);
  const minCodeSize = Math.max(2, bits);
  const width = images[0].width * scale;
  const height = images[0].height * scale;
  const writer = new ByteWriter();

  writer.ascii('GIF89a');
  writer.uint16(width);
  writer.uint16(height);
  writer.byte(0x80 | 0x70 | (bits - 1));
  writer.byte(TRANSPARENT_INDEX);
  writer.byte(0);
  const colors = new Uint8Array((1 << bits) * 3);
  for (const [color, index] of palette)
    colors.set(
      [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16)),
      index * 3,
    );
  writer.append(colors);

  // Playing once means no NETSCAPE block; otherwise its count is the number of extra repeats.
  if (plays !== 1) {
    writer.append([0x21, 0xff, 0x0b]);
    writer.ascii('NETSCAPE2.0');
    writer.append([0x03, 0x01]);
    writer.uint16(plays === 0 ? 0 : plays - 1);
    writer.byte(0);
  }

  images.forEach((image, frameIndex) => {
    writer.append([0x21, 0xf9, 0x04, (DISPOSE_TO_BACKGROUND << 2) | 0x01]);
    writer.uint16(delays[frameIndex]);
    writer.byte(TRANSPARENT_INDEX);
    writer.byte(0);
    writer.byte(0x2c);
    writer.uint16(0);
    writer.uint16(0);
    writer.uint16(width);
    writer.uint16(height);
    writer.byte(0);
    writer.byte(minCodeSize);
    writeSubBlocks(writer, lzwCompress(indexFrame(image, palette, scale), minCodeSize));
    if (writer.size > maxBytes) throw new GifTooLargeError(maxBytes);
  });

  writer.byte(0x3b);
  return writer.toUint8Array();
}

export function gifFileName(name: string, scale: PngScale): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'pixel-art'}@${scale}x.gif`;
}
