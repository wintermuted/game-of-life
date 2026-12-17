// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { acquireWorktreeLock } from '../../../.github/extensions/pixel-art-builder/worktree-lock.mjs';
import { CanvasService } from './plugin';

let root: string;
let service: CanvasService;

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return (error as { code: string }).code;
  }
  throw new Error('expected rejection');
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'pixel-service-'));
  service = new CanvasService(root);
  service.origin = 'http://127.0.0.1:4567';
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('CanvasService agent actions', () => {
  test('open issues a per-panel token in the URL fragment and reuses it on rehydrate', async () => {
    const first = (await service.invoke('open', {
      instanceId: 'pixel-1',
      documentId: 'artwork-aaaa0001',
    })) as {
      url: string;
    };
    const url = new URL(first.url);
    expect(url.origin).toBe('http://127.0.0.1:4567');
    expect(url.pathname).toBe('/canvas.html');
    expect(url.searchParams.get('document')).toBe('artwork-aaaa0001');
    expect(url.searchParams.has('token')).toBe(false);
    expect(new URLSearchParams(url.hash.slice(1)).get('token')).toMatch(/^[a-f0-9]{48}$/);
    const again = (await service.invoke('open', { instanceId: 'pixel-1' })) as { url: string };
    expect(new URL(again.url).hash).toBe(url.hash);
    expect(await code(service.invoke('open', { instanceId: '-bad' }))).toBe('invalid_input');
    expect(await service.invoke('close', { instanceId: 'pixel-1' })).toStrictEqual({ open: 0 });
  });

  test('create, list, read and save round-trip with revisions', async () => {
    const created = (await service.invoke('create_asset', {
      id: 'artwork-aaaa0001',
      name: 'Flag',
      width: 3,
      height: 2,
      pixels: ['#ff0000', null, null, null, null, '#0000ff'],
    })) as { revision: string };
    expect(
      await code(service.invoke('create_asset', { id: 'artwork-aaaa0001', name: 'Again' })),
    ).toBe('conflict');
    const listing = (await service.invoke('list_assets', {})) as { entries: unknown[] };
    expect(listing.entries).toStrictEqual([
      { id: 'artwork-aaaa0001', name: 'Flag', width: 3, height: 2, revision: created.revision },
    ]);
    const read = (await service.invoke('read_asset', { id: 'artwork-aaaa0001' })) as {
      document: { frames: { pixels: unknown[]; delayMs: number }[] };
      revision: string;
    };
    expect(read.document.frames).toStrictEqual([
      { pixels: ['#ff0000', null, null, null, null, '#0000ff'], delayMs: 100 },
    ]);
    const document = {
      ...read.document,
      frames: [{ pixels: [null, null, null, null, null, '#00ff00'], delayMs: 100 }],
    };
    expect(await code(service.invoke('save_asset', { id: 'artwork-aaaa0001', document }))).toBe(
      'invalid_input',
    );
    await service.invoke('save_asset', {
      id: 'artwork-aaaa0001',
      document,
      expectedRevision: read.revision,
    });
    expect(
      await code(
        service.invoke('save_asset', {
          id: 'artwork-aaaa0001',
          document,
          expectedRevision: read.revision,
        }),
      ),
    ).toBe('conflict');
    const saved = JSON.parse(
      await readFile(join(root, 'pixel-art', 'artwork-aaaa0001.pixel.json'), 'utf8'),
    );
    expect(saved.palette).toStrictEqual(['#00ff00']);
    expect(saved.frames).toStrictEqual([{ delayMs: 100, rows: ['000000', '000001'] }]);
  });

  test('create_asset accepts animation frames and a play count', async () => {
    const created = await service.invoke('create_asset', {
      id: 'blink-aaaa0001',
      name: 'Blink',
      width: 2,
      height: 1,
      plays: 2,
      frames: [{ pixels: ['#ff0000', null], delayMs: 250 }, { pixels: [null, '#ff0000'] }],
    });
    expect(created).toMatchObject({ document: { id: 'blink-aaaa0001', plays: 2 } });
    const read = (await service.invoke('read_asset', { id: 'blink-aaaa0001' })) as {
      document: { plays: number; frames: unknown[] };
    };
    expect(read.document.plays).toBe(2);
    expect(read.document.frames).toStrictEqual([
      { pixels: ['#ff0000', null], delayMs: 250 },
      { pixels: [null, '#ff0000'], delayMs: 100 },
    ]);
    const both = { name: 'Both', width: 2, height: 1, pixels: [null, null], frames: [] };
    expect(await code(service.invoke('create_asset', both))).toBe('invalid_input');
    expect(
      await code(service.invoke('create_asset', { name: 'Few', width: 2, height: 1, frames: [] })),
    ).toBe('invalid_artwork');
  });

  test('rejects invalid artwork with a structured code', async () => {
    expect(
      await code(
        service.invoke('create_asset', { name: 'Bad', width: 2, height: 1, pixels: ['#fff'] }),
      ),
    ).toBe('invalid_artwork');
    expect(
      await code(service.invoke('create_asset', { name: 'Huge', width: 129, height: 1 })),
    ).toBe('invalid_artwork');
    expect(await code(service.invoke('read_asset', { id: '../etc-passwd' }))).toBe('invalid_id');
    expect(await code(service.invoke('nope', {}))).toBe('unknown_method');
  });

  test('export_gif writes a GIF beside the artwork without overwriting by default', async () => {
    const frame = (id: string, pixels: (string | null)[], size = 2) =>
      service.invoke('create_asset', { id, name: id, width: size, height: size, pixels });
    await frame('walk-aaaa0001', ['#ff0000', null, null, null]);
    await frame('walk-aaaa0002', [null, null, null, '#00ff00']);
    await frame('wide-aaaa0003', new Array(9).fill('#0000ff'), 3);
    const input = {
      ids: ['walk-aaaa0001', 'walk-aaaa0002', 'walk-aaaa0001'],
      name: ' Walk  Cycle ',
      delayMs: 154,
      scale: 2,
    };
    expect(await service.invoke('export_gif', input)).toStrictEqual({
      path: 'pixel-art/walk-cycle@2x.gif',
      name: 'Walk Cycle',
      width: 4,
      height: 4,
      frames: 3,
      delayMs: 150,
      plays: 0,
      bytes: expect.any(Number),
    });
    const bytes = await readFile(join(root, 'pixel-art', 'walk-cycle@2x.gif'));
    expect(bytes.subarray(0, 6).toString('ascii')).toBe('GIF89a');
    expect([bytes.readUInt16LE(6), bytes.readUInt16LE(8)]).toStrictEqual([4, 4]);
    const listing = (await service.invoke('list_assets', {})) as { entries: unknown[] };
    expect(listing.entries).toHaveLength(3);

    expect(await code(service.invoke('export_gif', input))).toBe('conflict');
    const replaced = (await service.invoke('export_gif', {
      ...input,
      ids: ['walk-aaaa0002'],
      overwrite: true,
    })) as { frames: number };
    expect(replaced.frames).toBe(1);

    const fail = (overrides: Record<string, unknown>) =>
      code(service.invoke('export_gif', { ...input, ...overrides }));
    expect(await fail({ ids: ['walk-aaaa0001', 'wide-aaaa0003'] })).toBe('unsupported_gif');
    expect(await fail({ ids: ['missing-aaaa0009'] })).toBe('not_found');
    expect(await fail({ ids: [] })).toBe('invalid_input');
    expect(await fail({ ids: ['../escape'] })).toBe('invalid_id');
    expect(await fail({ name: '   ' })).toBe('invalid_input');
    expect(await fail({ scale: 3 })).toBe('invalid_input');
    expect(await fail({ plays: -1 })).toBe('invalid_input');
    expect(await code(service.coordinator.files.writeExport('../x@1x.gif', bytes, 'create'))).toBe(
      'invalid_input',
    );
  });

  test("export_gif keeps an animated artwork's own delays and play count by default", async () => {
    await service.invoke('create_asset', {
      id: 'blink-aaaa0001',
      name: 'Blink',
      width: 1,
      height: 1,
      plays: 3,
      frames: [
        { pixels: ['#ff0000'], delayMs: 250 },
        { pixels: [null], delayMs: 40 },
      ],
    });
    const result = await service.invoke('export_gif', { ids: ['blink-aaaa0001'], name: 'Blink' });
    expect(result).toMatchObject({ frames: 2, delayMs: null, plays: 3, width: 4 });
    const bytes = await readFile(join(root, 'pixel-art', 'blink@4x.gif'));
    const delays = [...bytes.keys()]
      .filter((at) => bytes[at] === 0x21 && bytes[at + 1] === 0xf9)
      .map((at) => bytes.readUInt16LE(at + 4));
    expect(delays).toStrictEqual([25, 4]);
    const loop = bytes.indexOf('NETSCAPE2.0') + 13;
    expect(bytes.readUInt16LE(loop)).toBe(2);

    // Repeating one artwork is a sequence, so it loops unless plays is given.
    const twice = await service.invoke('export_gif', {
      ids: ['blink-aaaa0001', 'blink-aaaa0001'],
      name: 'Blink twice',
    });
    expect(twice).toMatchObject({ frames: 4, plays: 0 });
  });
});

describe('worktree lock', () => {
  test('allows one canvas provider per worktree and recovers an abandoned lock', async () => {
    await mkdir(join(root, 'node_modules'));
    const release = await acquireWorktreeLock(root);
    await expect(acquireWorktreeLock(root)).rejects.toThrow(/already has a Pixel Art Builder/);
    await release();
    const lock = join(root, 'node_modules', '.pixel-art-canvas.lock');
    await writeFile(lock, '999999');
    const recovered = await acquireWorktreeLock(root);
    expect(await readFile(lock, 'utf8')).toBe(String(process.pid));
    await recovered();
  });
});
