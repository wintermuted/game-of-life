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

export interface GifExportResult {
  path: string;
  name: string;
  width: number;
  height: number;
  frames: number;
  // null when each frame keeps the delay saved with its artwork.
  delayMs: number | null;
  plays: number;
  bytes: number;
}

function invalid(message: string): CanvasFault {
  return new CanvasFault('invalid_input', message);
}

function frameIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_GIF_FRAMES)
    throw invalid(`ids must list 1-${MAX_GIF_FRAMES} artwork ids in frame order.`);
  if (!value.every(isValidDocumentId)) throw new CanvasFault('invalid_id', 'An id is malformed.');
  return value;
}

function exportName(value: unknown): string {
  const name = typeof value === 'string' ? normalizeName(value) : '';
  if (name.length === 0 || name.length > MAX_NAME_LENGTH)
    throw invalid(`name must be 1-${MAX_NAME_LENGTH} characters.`);
  return name;
}

function wholeNumber(value: unknown, max: number, label: string): number | null {
  if (value === undefined) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max)
    throw invalid(`${label} must be a whole number from 0 to ${max}.`);
  return value;
}

// Builds a GIF from saved artwork (never unsaved panel edits) and writes it beside the
// artwork as pixel-art/<name>@<scale>x.gif, refusing to replace an existing file by default.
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
