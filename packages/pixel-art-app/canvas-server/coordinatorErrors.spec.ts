// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PixelDocument,
  PixelDocumentError,
  createPixelDocument,
  serializePixelDocument,
} from '../src/domain';
import { ArtworkCoordinator, PanelState } from './coordinator';
import { ArtworkFiles, CanvasFault, MAX_FILE_BYTES } from './files';

const ID = 'artwork-aaaa0001';
const STALE = '0'.repeat(32);
let root: string;
let files: ArtworkFiles;
let coordinator: ArtworkCoordinator;

function art(name = 'Art', id = ID): PixelDocument {
  return createPixelDocument({ id, name, width: 2, height: 1 });
}

function connected(instanceId: string): PanelState {
  const panel = coordinator.openPanel(instanceId);
  panel.connections = 1;
  return panel;
}

async function fileAt(path: string[], text: string): Promise<void> {
  await mkdir(join(root, ...path.slice(0, -1)), { recursive: true });
  await writeFile(join(root, ...path), text);
}

// Returns the fault an action fails with, as the status, code, key and values a panel receives.
async function fault(
  action: () => unknown,
): Promise<{ status: number; code: string; key?: string; values?: unknown }> {
  try {
    await action();
  } catch (error) {
    const { status, code, localized } = error as CanvasFault;
    return { status, code, key: localized?.key, values: localized?.values };
  }
  throw new Error('expected a fault');
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'pixel-faults-'));
  files = new ArtworkFiles(root);
  coordinator = new ArtworkCoordinator(files, { pauseTimeoutMs: 50 });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('canvas faults a panel can show', () => {
  test('name a translatable message for access, missing artwork and leases', async () => {
    const owner = connected('panel-a');
    const other = connected('panel-b');
    expect(await fault(() => coordinator.authorize('panel-a', 'wrong'))).toStrictEqual({
      status: 401,
      code: 'unauthorized',
      key: 'canvasUnauthorized',
      values: {},
    });
    expect(await fault(() => coordinator.read(ID))).toStrictEqual({
      status: 404,
      code: 'not_found',
      key: 'artworkNotFound',
      values: { id: ID },
    });
    const saved = await coordinator.save(art(), null, { kind: 'panel', panel: owner });
    expect(
      await fault(() =>
        coordinator.save(art('B'), saved.revision, { kind: 'panel', panel: other }),
      ),
    ).toStrictEqual({ status: 423, code: 'not_owner', key: 'notOwner', values: {} });
    expect(await fault(() => coordinator.remove(ID, saved.revision, other))).toStrictEqual({
      status: 423,
      code: 'not_owner',
      key: 'notOwnerDelete',
      values: {},
    });
  });

  test('name a translatable message for each write conflict', async () => {
    const panel = connected('panel-a');
    const agent = { kind: 'agent' } as const;
    expect(await fault(() => coordinator.save(art(), STALE, agent))).toMatchObject({
      status: 409,
      key: 'deletedSinceOpened',
    });
    await coordinator.save(art(), null, agent);
    expect(await fault(() => coordinator.save(art('B'), null, agent))).toStrictEqual({
      status: 409,
      code: 'conflict',
      key: 'alreadyExists',
      values: { id: ID },
    });
    expect(await fault(() => coordinator.save(art('B'), STALE, agent))).toMatchObject({
      status: 409,
      key: 'changedSinceEdits',
    });
    expect(await fault(() => coordinator.remove(ID, STALE, panel))).toMatchObject({
      status: 409,
      key: 'changedBeforeDelete',
    });
  });

  test('name a translatable message for artwork files that cannot be read', async () => {
    await fileAt(
      ['pixel-art', `${ID}.pixel.json`],
      JSON.stringify(art('Other', 'artwork-bbbb0002')),
    );
    expect(await fault(() => coordinator.read(ID))).toStrictEqual({
      status: 400,
      code: 'invalid_artwork',
      key: 'fileIdMismatch',
      values: {},
    });
    await fileAt(['pixel-art', `${ID}.pixel.json`], ' '.repeat(MAX_FILE_BYTES + 1));
    expect(await fault(() => coordinator.read(ID))).toStrictEqual({
      status: 400,
      code: 'too_large',
      key: 'artworkTooLarge',
      values: { id: ID, max: MAX_FILE_BYTES },
    });
    const extra = { ...JSON.parse(serializePixelDocument(art())), extra: 1 };
    await fileAt(['pixel-art', `${ID}.pixel.json`], JSON.stringify(extra));
    const invalid = await coordinator.read(ID).catch((error: CanvasFault) => error.localized);
    expect(invalid).toBeInstanceOf(PixelDocumentError);
    const problems = (invalid as PixelDocumentError).problems;
    expect(problems.map(({ key, values }) => ({ key, values }))).toStrictEqual([
      { key: 'docUnknownField', values: { field: 'extra' } },
    ]);
    await expect(files.write(ID, ' '.repeat(MAX_FILE_BYTES + 1), 'replace')).rejects.toMatchObject({
      code: 'too_large',
      localized: { key: 'saveTooLarge' },
    });
  });

  test('name a translatable message for drafts that are missing or malformed', async () => {
    const draft = (text: string) => fileAt(['pixel-art', '.drafts', `${ID}.pixel.json`], text);
    expect(await fault(() => coordinator.readDraft(ID))).toStrictEqual({
      status: 404,
      code: 'not_found',
      key: 'draftNotFound',
      values: { id: ID },
    });
    for (const text of ['{not json', 'null', '{"baseRevision":null,"document":{},"x":1}']) {
      await draft(text);
      expect(await fault(() => coordinator.readDraft(ID))).toMatchObject({ key: 'draftMalformed' });
    }
    await draft(JSON.stringify({ baseRevision: null, document: art('Other', 'artwork-bbbb0002') }));
    expect(await fault(() => coordinator.readDraft(ID))).toMatchObject({ key: 'draftIdMismatch' });
  });
});
