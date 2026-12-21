import { ErrorKey, ErrorValues, PixelArtError } from '../i18n/PixelArtError';
import { PixelDocument, PixelImage, frameImage, isPixelColor, isValidDimension } from './document';
import { PngScale, isPngScale, PNG_SCALES } from './png';

/**
 * The most opaque colors a GIF can use across all frames. Palette index 0 is reserved for
 * transparency, leaving 255 slots.
 */
export const MAX_GIF_COLORS = 255;
/** The shortest frame delay written to a GIF, in milliseconds; browsers slow anything shorter. */
export const MIN_GIF_DELAY_MS = 20;
/** The longest frame delay a GIF can store, in milliseconds. */
export const MAX_GIF_DELAY_MS = 655_350;
/** The default GIF frame delay, in milliseconds. */
export const DEFAULT_GIF_DELAY_MS = 100;
/** The most frames one GIF can have. */
export const MAX_GIF_FRAMES = 256;
/** The most times a GIF can be set to play. */
const MAX_GIF_PLAYS = 65_536;

const TRANSPARENT_INDEX = 0;
const MAX_LZW_CODES = 4096;
const MAX_SUB_BLOCK = 255;
// Restore-to-background so transparent areas never show the previous frame.
const DISPOSE_TO_BACKGROUND = 2;

/** One frame of a GIF to encode. */
export interface GifFrame {
  /** The frame's image. Every frame of a GIF must have the same size. */
  image: PixelImage;
  /** How long the frame shows, in milliseconds. It is stored in 10 ms units, at least 20 ms. */
  delayMs: number;
}

/** Settings for {@link encodeGif}. */
export interface GifOptions {
  /** The output pixels per artwork pixel. Defaults to `1`. */
  scale?: PngScale;
  /** How many times it plays, from `0` to `65536`; `0` loops forever. Defaults to `0`. */
  plays?: number;
  /** The output size, in bytes, at which encoding stops, bounding memory use. Defaults to none. */
  maxBytes?: number;
}

/** An error thrown when frames can't be encoded as a GIF. */
export class GifEncodeError extends PixelArtError {
  /**
   * Creates an error from a catalog message.
   *
   * @param key - The error message's id.
   * @param values - The values for the message's placeholders.
   */
  constructor(key: ErrorKey, values?: ErrorValues) {
    super(key, values);
    this.name = 'GifEncodeError';
  }
}

/** An error thrown when an encoded GIF would pass its `maxBytes` limit. */
export class GifTooLargeError extends GifEncodeError {
  /** Creates an error that names the byte limit that was passed. */
  constructor(maxBytes: number) {
    super('gifTooLarge', { max: maxBytes });
    this.name = 'GifTooLargeError';
  }
}

/**
 * Converts a frame delay to the 10 ms units GIFs store, clamped from
 * {@link MIN_GIF_DELAY_MS} to {@link MAX_GIF_DELAY_MS}, since browsers slow anything under
 * 20 ms.
 *
 * @throws `GifEncodeError` if the delay is negative or not finite.
 */
export function gifDelayUnits(delayMs: number): number {
  if (!Number.isFinite(delayMs) || delayMs < 0) throw new GifEncodeError('gifDelay');
  const clamped = Math.min(MAX_GIF_DELAY_MS, Math.max(MIN_GIF_DELAY_MS, delayMs));
  return Math.round(clamped / 10);
}

/** A growable byte buffer for writing a GIF file. */
class ByteWriter {
  private buffer = new Uint8Array(1024);
  private length = 0;

  /** The number of bytes written so far. */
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

  /** Writes the low 8 bits of a number. */
  byte(value: number): void {
    this.reserve(1);
    this.buffer[this.length++] = value & 0xff;
  }

  /** Writes the low 16 bits of a number, little-endian. */
  uint16(value: number): void {
    this.byte(value);
    this.byte(value >>> 8);
  }

  /** Writes one byte per character, which must be ASCII. */
  ascii(text: string): void {
    for (let index = 0; index < text.length; index++) this.byte(text.charCodeAt(index));
  }

  /** Writes the low 8 bits of each value. */
  append(values: ArrayLike<number>): void {
    this.reserve(values.length);
    for (let index = 0; index < values.length; index++)
      this.buffer[this.length++] = values[index] & 0xff;
  }

  /** Returns a copy of the bytes written so far. */
  toUint8Array(): Uint8Array {
    return this.buffer.slice(0, this.length);
  }
}

/**
 * Returns the GIF palette index (from `1`) of every color in the images, in first-use order.
 *
 * @throws `GifEncodeError` if the images use more than {@link MAX_GIF_COLORS} colors.
 */
function buildPalette(images: readonly PixelImage[]): Map<string, number> {
  const palette = new Map<string, number>();
  for (const image of images)
    for (const pixel of image.pixels)
      if (pixel && !palette.has(pixel)) {
        if (palette.size === MAX_GIF_COLORS)
          throw new GifEncodeError('gifColors', { max: MAX_GIF_COLORS });
        palette.set(pixel, palette.size + 1);
      }
  return palette;
}

/** Returns the fewest bits (at least 1) whose color table holds `colorCount` entries. */
function tableBits(colorCount: number): number {
  let bits = 1;
  while (1 << bits < colorCount) bits++;
  return bits;
}

/** Returns an image's palette indexes, row by row, enlarged by `scale` in each direction. */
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

/**
 * Compresses palette indexes into a GIF LZW code stream, not yet split into sub-blocks.
 *
 * @param indices - The palette indexes, at least one, each less than `2 ** minCodeSize`.
 * @param minCodeSize - The GIF minimum code size, in bits, from 2 to 8.
 * @returns The packed codes, least significant bit first.
 */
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

/** Writes data as GIF sub-blocks of up to 255 bytes each, followed by a block terminator. */
function writeSubBlocks(writer: ByteWriter, data: Uint8Array): void {
  for (let offset = 0; offset < data.length; offset += MAX_SUB_BLOCK) {
    const block = data.subarray(offset, offset + MAX_SUB_BLOCK);
    writer.byte(block.length);
    writer.append(block);
  }
  writer.byte(0);
}

/** Returns whether an image has valid dimensions and one valid pixel per position. */
function validImage(image: PixelImage): boolean {
  return (
    isValidDimension(image.width) &&
    isValidDimension(image.height) &&
    image.pixels.length === image.width * image.height &&
    image.pixels.every((pixel) => pixel === null || isPixelColor(pixel))
  );
}

/**
 * Returns the images of GIF frames after checking them.
 *
 * @throws `GifEncodeError` if there are no frames or more than {@link MAX_GIF_FRAMES}, or
 * if any image is invalid or differs in size from the first.
 */
function validateFrames(frames: readonly GifFrame[]): PixelImage[] {
  if (frames.length === 0) throw new GifEncodeError('gifNoFrames');
  if (frames.length > MAX_GIF_FRAMES)
    throw new GifEncodeError('gifFrameLimit', { count: MAX_GIF_FRAMES });
  const images = frames.map((frame) => frame.image);
  if (!images.every(validImage)) throw new GifEncodeError('gifInvalidImage');
  const [{ width, height }] = images;
  if (images.some((image) => image.width !== width || image.height !== height))
    throw new GifEncodeError('gifFrameSize');
  return images;
}

/** Returns every frame of one artwork as GIF frames, with their own delays. */
export function documentGifFrames(document: PixelDocument): GifFrame[] {
  return document.frames.map((frame, index) => ({
    image: frameImage(document, index),
    delayMs: frame.delayMs,
  }));
}

/**
 * Returns every frame of several artworks in order as GIF frames, all with one shared delay.
 *
 * @param documents - The artworks, in playback order.
 * @param delayMs - The delay for every frame, in milliseconds.
 */
export function sequenceGifFrames(
  documents: readonly PixelDocument[],
  delayMs: number,
): GifFrame[] {
  return documents.flatMap((document) =>
    documentGifFrames(document).map((frame) => ({ ...frame, delayMs })),
  );
}

/**
 * Encodes frames as an animated GIF89a file with a transparent background.
 *
 * @returns The bytes of the GIF file.
 * @throws `GifEncodeError` if the options or frames are invalid, or the frames use too many
 * colors.
 * @throws `GifTooLargeError` if the output passes `options.maxBytes`.
 */
export function encodeGif(frames: readonly GifFrame[], options: GifOptions = {}): Uint8Array {
  const { scale = 1, plays = 0, maxBytes = Infinity } = options;
  if (!isPngScale(scale)) throw new GifEncodeError('gifScale', { scales: PNG_SCALES.join(', ') });
  if (!Number.isInteger(plays) || plays < 0 || plays > MAX_GIF_PLAYS)
    throw new GifEncodeError('gifPlays', { max: MAX_GIF_PLAYS });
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

/**
 * Returns a file name for a GIF export, such as `my-sprite@4x.gif`. The name is slugged to
 * lowercase letters, digits and hyphens, or `pixel-art` if nothing is left.
 */
export function gifFileName(name: string, scale: PngScale): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'pixel-art'}@${scale}x.gif`;
}
