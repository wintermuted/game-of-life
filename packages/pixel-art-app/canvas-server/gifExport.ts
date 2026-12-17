import {
  DEFAULT_GIF_DELAY_MS,
  GifEncodeError,
  MAX_GIF_FRAMES,
  MAX_NAME_LENGTH,
  PixelDocument,
  encodeGif,
  gifDelayUnits,
  gifFileName,
  isPngScale,
  isValidDocumentId,
  normalizeName,
} from '../src/domain';
import { ArtworkCoordinator } from './coordinator';
import { CanvasFault } from './files';

export interface GifExportResult {
  path: string;
  name: string;
  width: number;
  height: number;
  frames: number;
  delayMs: number;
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

function wholeNumber(value: unknown, fallback: number, max: number, label: string): number {
  if (value === undefined) return fallback;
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
  const delayMs = wholeNumber(input.delayMs, DEFAULT_GIF_DELAY_MS, 655_350, 'delayMs');
  const plays = wholeNumber(input.plays, 0, 65_536, 'plays');
  const scale = input.scale ?? 4;
  if (!isPngScale(scale)) throw invalid('scale must be 1, 2, 4 or 8.');
  if (input.overwrite !== undefined && typeof input.overwrite !== 'boolean')
    throw invalid('overwrite must be a boolean.');

  const loaded = new Map<string, PixelDocument>();
  for (const id of ids) if (!loaded.has(id)) loaded.set(id, (await coordinator.read(id)).document);
  const documents = ids.map((id) => loaded.get(id) as PixelDocument);

  let bytes: Uint8Array;
  try {
    bytes = encodeGif(
      documents.map((document) => ({ document, delayMs })),
      { scale, plays },
    );
  } catch (error) {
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
    frames: documents.length,
    delayMs: gifDelayUnits(delayMs) * 10,
    plays,
    bytes: bytes.byteLength,
  };
}
