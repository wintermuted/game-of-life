import { randomUUID } from 'node:crypto';
import type { Plugin } from 'vite';
import {
  DEFAULT_FRAME_DELAY_MS,
  PixelDocumentError,
  assertPixelDocument,
  createPixelDocument,
  isValidDocumentId,
} from '../src/domain';
import { ArtworkCoordinator } from './coordinator';
import { ArtworkFiles, CanvasFault } from './files';
import { exportGif } from './gifExport';
import { createCanvasMiddleware } from './http';

export const CANVAS_MODE = 'copilot-canvas';
export const CANVAS_PLUGIN_NAME = 'pixel-art-canvas';

type Input = Record<string, unknown>;

function object(input: unknown): Input {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    throw new CanvasFault('invalid_input', 'Input must be an object.');
  return input as Input;
}

function requireId(value: unknown): string {
  if (!isValidDocumentId(value)) throw new CanvasFault('invalid_id', 'id is malformed.');
  return value;
}

const INSTANCE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export class CanvasService {
  readonly coordinator: ArtworkCoordinator;
  origin: string | null = null;

  constructor(root: string, coordinator?: ArtworkCoordinator) {
    this.coordinator = coordinator ?? new ArtworkCoordinator(new ArtworkFiles(root));
  }

  get panels(): ArtworkCoordinator['panels'] {
    return this.coordinator.panels;
  }

  async invoke(method: string, rawInput: unknown): Promise<unknown> {
    try {
      return await this.dispatch(method, rawInput);
    } catch (error) {
      if (error instanceof PixelDocumentError)
        throw new CanvasFault('invalid_artwork', error.errors.join('; '));
      throw error;
    }
  }

  private async dispatch(method: string, rawInput: unknown): Promise<unknown> {
    const input = object(rawInput ?? {});
    switch (method) {
      case 'open':
        return this.open(input);
      case 'close':
        if (typeof input.instanceId === 'string') this.coordinator.closePanel(input.instanceId);
        return { open: this.panels.size };
      case 'list_assets':
        return this.coordinator.list();
      case 'read_asset':
        return this.coordinator.read(requireId(input.id));
      case 'create_asset':
        return this.create(input);
      case 'save_asset': {
        const document = assertPixelDocument(input.document);
        if (document.id !== requireId(input.id))
          throw new CanvasFault('invalid_input', 'document.id must equal id.');
        if (typeof input.expectedRevision !== 'string')
          throw new CanvasFault(
            'invalid_input',
            'expectedRevision is required; read_asset first. Use create_asset for new artwork.',
          );
        return this.coordinator.save(document, input.expectedRevision, { kind: 'agent' });
      }
      case 'export_gif':
        return exportGif(this.coordinator, input);
      default:
        throw new CanvasFault('unknown_method', `Unknown canvas method ${method}.`);
    }
  }

  private open(input: Input): { url: string; documentId: string | null } {
    if (!this.origin) throw new CanvasFault('unavailable', 'Canvas server is not listening.', 503);
    const { instanceId, documentId } = input;
    if (typeof instanceId !== 'string' || !INSTANCE_PATTERN.test(instanceId))
      throw new CanvasFault('invalid_input', 'instanceId is malformed.');
    if (documentId !== undefined) requireId(documentId);
    const panel = this.coordinator.openPanel(
      instanceId,
      (documentId as string | undefined) ?? null,
    );
    const query = new URLSearchParams({ panel: instanceId });
    if (panel.documentId) query.set('document', panel.documentId);
    return {
      url: `${this.origin}/canvas.html?${query}#token=${panel.token}`,
      documentId: panel.documentId,
    };
  }

  private create(input: Input): Promise<unknown> {
    const id = input.id === undefined ? randomUUID() : requireId(input.id);
    const { name, width, height, pixels, frames, plays } = input;
    const base =
      typeof name === 'string'
        ? createPixelDocument({ id, name, width: width as number, height: height as number })
        : null;
    if (!base) throw new CanvasFault('invalid_input', 'name is required.');
    if (pixels !== undefined && frames !== undefined)
      throw new CanvasFault('invalid_input', 'Pass pixels (one frame) or frames, not both.');
    // pixels is shorthand for a single frame; frame delays default like new artwork.
    const layers =
      frames === undefined
        ? [{ pixels: pixels ?? base.frames[0].pixels }]
        : Array.isArray(frames)
          ? frames
          : null;
    if (!layers) throw new CanvasFault('invalid_input', 'frames must be an array.');
    const document = assertPixelDocument({
      ...base,
      plays: plays ?? base.plays,
      frames: layers.map((frame: unknown) =>
        typeof frame === 'object' && frame !== null && !Array.isArray(frame)
          ? { delayMs: DEFAULT_FRAME_DELAY_MS, ...frame }
          : frame,
      ),
    });
    return this.coordinator.save(document, null, { kind: 'agent' });
  }
}

export function pixelArtCanvasPlugin(root: string): Plugin & { api: { canvas: CanvasService } } {
  const service = new CanvasService(root);
  return {
    name: CANVAS_PLUGIN_NAME,
    api: { canvas: service },
    configureServer(server) {
      server.middlewares.use(createCanvasMiddleware(service.coordinator, () => service.origin));
    },
  };
}
