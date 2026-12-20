const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_SIDE = 4096;
const MAX_PIXELS = 4_194_304;
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const IHDR = 0x49484452;
const IDAT = 0x49444154;
const IEND = 0x49454e44;
const ACTL = 0x6163544c;

/**
 * Reads the size of a static PNG from its header and checks its chunks, without decoding
 * its pixels.
 *
 * @param bytes - The file bytes, at most 8 MB.
 * @returns The width and height, in pixels.
 * @throws `Error` with a user-facing message if the file is over 8 MB, is not a well-formed
 * PNG, is animated, or is over 4,096 pixels on a side or 4,194,304 pixels in total.
 */
export function inspectStaticPng(bytes: ArrayBuffer): { width: number; height: number } {
  if (bytes.byteLength > MAX_FILE_BYTES) throw new Error('Choose a PNG no larger than 8 MB.');
  const signature = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, PNG_SIGNATURE.length));
  const data = new DataView(bytes);
  const invalid = 'This file is not a valid PNG. Choose a static PNG spritesheet.';
  if (
    data.byteLength < 33 ||
    !PNG_SIGNATURE.every((byte, i) => signature[i] === byte) ||
    data.getUint32(8) !== 13 ||
    data.getUint32(12) !== IHDR
  )
    throw new Error(invalid);
  const width = data.getUint32(16);
  const height = data.getUint32(20);
  if (!width || !height) throw new Error(invalid);
  if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS)
    throw new Error(
      'The PNG must fit within 4,096 pixels on each side and 4,194,304 pixels total.',
    );

  let hasImage = false;
  for (let offset = 33; offset + 12 <= data.byteLength;) {
    const size = data.getUint32(offset);
    const type = data.getUint32(offset + 4);
    const next = offset + size + 12;
    if (next > data.byteLength || type === IHDR) break;
    if (type === ACTL) throw new Error('Animated PNGs are not supported. Choose a static sheet.');
    if (type === IDAT) hasImage = true;
    if (type === IEND) {
      if (size === 0 && hasImage && next === data.byteLength) return { width, height };
      break;
    }
    offset = next;
  }
  throw new Error(invalid);
}

/**
 * Decodes a static PNG spritesheet into RGBA pixels, after checking it like
 * {@link inspectStaticPng}.
 *
 * @throws `Error` with a user-facing message if the file is too large, is not a static PNG,
 * or cannot be decoded.
 */
export async function decodeSpritesheet(file: Blob): Promise<ImageData> {
  if (file.size > MAX_FILE_BYTES) throw new Error('Choose a PNG no larger than 8 MB.');
  const { width, height } = inspectStaticPng(await file.arrayBuffer());
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('The PNG could not be decoded. Try exporting the sheet again.');
  }
  try {
    if (bitmap.width !== width || bitmap.height !== height)
      throw new Error('The decoded PNG does not match its declared dimensions.');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser could not read the PNG pixels.');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}
