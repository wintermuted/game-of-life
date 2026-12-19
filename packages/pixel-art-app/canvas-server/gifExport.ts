import {
  GifEncodeError,
  GifTooLargeError,
  MAX_GIF_FRAMES,
  MAX_NAME_LENGTH,
  MAX_FRAME_DELAY_MS,
  MAX_PLAYS,
  PixelDocument,
  documentGifFrames,
  encodeGif,
  gifDelayUnits,
  gifFileName,
  isPngScale,
  isValidDocumentId,
  normalizeName,
  sequenceGifFrames,
} from '../src/domain';
import { ArtworkCoordinator } from './coordinator';
import { CanvasFault, MAX_EXPORT_BYTES } from './files';

/** What {@link exportGif} wrote. */
export interface GifExportResult {
  /** The worktree-relative path of the GIF, such as `pixel-art/cat-walk@4x.gif`. */
  path: string;
  /** The normalized export name. */
  name: string;
  /** The GIF width, in output pixels after scaling. */
  width: number;
  /** The GIF height, in output pixels after scaling. */
  height: number;
  /** The number of GIF frames. */
  frames: number;
  /**
   * The delay applied to every frame, in milliseconds and stored in 10 ms units, or `null`
   * when each frame keeps the delay saved with its artwork.
   */
  delayMs: number | null;
  /** How many times the animation plays; `0` loops forever. */
  plays: number;
  /** The GIF file size, in bytes. */
  bytes: number;
}

/** Returns an `'invalid_input'` fault with a message. */
function invalid(message: string): CanvasFault {
  return new CanvasFault('invalid_input', message);
}

/**
 * Checks the requested frame ids.
 *
 * @throws `CanvasFault` `'invalid_input'` if the value is not an array of 1 to
 * {@link MAX_GIF_FRAMES} items, or `'invalid_id'` if any id is malformed.
 */
function frameIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_GIF_FRAMES)
    throw invalid(`ids must list 1-${MAX_GIF_FRAMES} artwork ids in frame order.`);
  if (!value.every(isValidDocumentId)) throw new CanvasFault('invalid_id', 'An id is malformed.');
  return value;
}

/**
 * Normalizes the requested export name.
 *
 * @throws `CanvasFault` `'invalid_input'` if the name is not a string of 1 to
 * {@link MAX_NAME_LENGTH} characters after normalizing.
 */
function exportName(value: unknown): string {
  const name = typeof value === 'string' ? normalizeName(value) : '';
  if (name.length === 0 || name.length > MAX_NAME_LENGTH)
    throw invalid(`name must be 1-${MAX_NAME_LENGTH} characters.`);
  return name;
}

/**
 * Checks an optional whole-number input.
 *
 * @param value - The raw input.
 * @param max - The largest allowed value.
 * @param label - The input name used in the error message.
 * @returns The number, or `null` if the value is `undefined`.
 * @throws `CanvasFault` `'invalid_input'` if the value is not an integer from 0 to `max`.
 */
function wholeNumber(value: unknown, max: number, label: string): number | null {
  if (value === undefined) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max)
    throw invalid(`${label} must be a whole number from 0 to ${max}.`);
  return value;
}

/**
 * Builds a GIF from saved artwork (never unsaved panel edits) and writes it beside the
 * artwork as `pixel-art/<name>@<scale>x.gif`, refusing to replace an existing file by default.
 *
 * Each id adds all of its artwork's frames, in order. Without `delayMs`, frames keep their
 * saved delays; without `plays`, a single artwork keeps its play count and a sequence loops.
 *
 * @param coordinator - The coordinator whose queue the read, encode and write run in.
 * @param input - The tool input: `ids` (1 to {@link MAX_GIF_FRAMES} artwork ids), `name`,
 * and optional `delayMs`, `plays`, `scale` (1, 2, 4 or 8; defaults to 4) and `overwrite`.
 * @throws `CanvasFault` `'invalid_input'` or `'invalid_id'` if the input is invalid,
 * `'too_large'` if the GIF exceeds {@link MAX_EXPORT_BYTES}, `'unsupported_gif'` if the
 * frames cannot be encoded, or any fault from reading artwork or writing the file.
 */
export async function exportGif(
  coordinator: ArtworkCoordinator,
  input: Record<string, unknown>,
): Promise<GifExportResult> {
  const ids = frameIds(input.ids);
  const name = exportName(input.name);
  const delayMs = wholeNumber(input.delayMs, MAX_FRAME_DELAY_MS, 'delayMs');
  const requestedPlays = wholeNumber(input.plays, MAX_PLAYS, 'plays');
  const scale = input.scale ?? 4;
  if (!isPngScale(scale)) throw invalid('scale must be 1, 2, 4 or 8.');
  if (input.overwrite !== undefined && typeof input.overwrite !== 'boolean')
    throw invalid('overwrite must be a boolean.');

  // Reads, encodes and writes in the coordinator's queue so saves cannot interleave.
  return coordinator.exclusive(async () => {
    const loaded = new Map<string, PixelDocument>();
    for (const id of ids)
      if (!loaded.has(id)) loaded.set(id, (await coordinator.read(id)).document);
    const documents = ids.map((id) => loaded.get(id) as PixelDocument);

    // Without overrides, one artwork exports exactly as saved: its own delays and play count.
    const frames =
      delayMs === null
        ? documents.flatMap((document) => documentGifFrames(document))
        : sequenceGifFrames(documents, delayMs);
    const plays = requestedPlays ?? (ids.length === 1 ? documents[0].plays : 0);
    let bytes: Uint8Array;
    try {
      bytes = encodeGif(frames, { scale, plays, maxBytes: MAX_EXPORT_BYTES });
    } catch (error) {
      if (error instanceof GifTooLargeError) throw new CanvasFault('too_large', error.message);
      if (error instanceof GifEncodeError) throw new CanvasFault('unsupported_gif', error.message);
      throw error;
    }
    const path = await coordinator.files.writeExport(
      gifFileName(name, scale),
      bytes,
      input.overwrite ? 'replace' : 'create',
    );
    return {
      path,
      name,
      width: documents[0].width * scale,
      height: documents[0].height * scale,
      frames: frames.length,
      delayMs: delayMs === null ? null : gifDelayUnits(delayMs) * 10,
      plays,
      bytes: bytes.byteLength,
    };
  });
}
