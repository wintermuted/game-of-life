// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPixelDocument, PixelDocument, serializePixelDocument } from '../src/domain';
import { ArtworkCoordinator, ArtworkEvent, PanelState } from './coordinator';
import { ArtworkFiles, CanvasFault } from './files';

const ID = 'artwork-aaaa0001';
let root: string;
let files: ArtworkFiles;
let coordinator: ArtworkCoordinator;

function art(name = 'Art', color: string | null = null, id = ID): PixelDocument {
  const base = createPixelDocument({ id, name, width: 2, height: 1 });
  return { ...base, frames: [{ pixels: [color, null], delayMs: 100 }] };
}

function connected(instanceId: string): PanelState {
  const panel = coordinator.openPanel(instanceId);
  panel.connections = 1;
  return panel;
}

async function rejection(promise: Promise<unknown>): Promise<CanvasFault> {
  try {
    await promise;
  } catch (error) {
    return error as CanvasFault;
  }
  throw new Error('expected rejection');
}

// Answers pause requests on one event-stream connection the way the browser client would.
function autoAck(panel: PanelState, dirty: boolean, log: ArtworkEvent[] = []): () => void {
  return coordinator.connect(panel, (event) => {
    log.push(event);
    if (event.type === 'pause')
      queueMicrotask(() =>
        coordinator.acknowledgePause(panel, {
          requestId: event.requestId,
          connection: event.connection,
          dirty,
          documentId: event.id,
        }),
      );
  }).close;
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'pixel-coordinator-'));
  files = new ArtworkFiles(root);
  coordinator = new ArtworkCoordinator(files, { pauseTimeoutMs: 50 });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('ArtworkCoordinator writes', () => {
  test('creates are create-only and replaces require the current revision', async () => {
    const created = await coordinator.save(art(), null, { kind: 'agent' });
    expect((await rejection(coordinator.save(art('Other'), null, { kind: 'agent' }))).code).toBe(
      'conflict',
    );
    const updated = await coordinator.save(art('B'), created.revision, { kind: 'agent' });
    expect(
      (await rejection(coordinator.save(art('C'), created.revision, { kind: 'agent' }))).code,
    ).toBe('conflict');
    expect((await coordinator.read(ID)).revision).toBe(updated.revision);
    expect((await coordinator.read(ID)).document.name).toBe('B');
  });

  test('a stale recovered draft cannot overwrite a newer agent save', async () => {
    const panel = connected('panel-a');
    coordinator.reportPanel(panel, { documentId: ID, dirty: false, revision: null });
    const a = await coordinator.save(art('A'), null, { kind: 'panel', panel });
    await coordinator.saveDraft(panel, art('A prime', '#ff0000'), a.revision);
    coordinator.closePanel('panel-a');
    const b = await coordinator.save(art('B', '#00ff00'), a.revision, { kind: 'agent' });

    const recovering = connected('panel-b');
    const draft = await coordinator.readDraft(ID);
    expect(draft.revision).toBe(a.revision);
    coordinator.reportPanel(recovering, { documentId: ID, dirty: true, revision: draft.revision });
    const error = await rejection(
      coordinator.save(draft.document, draft.revision, { kind: 'panel', panel: recovering }),
    );
    expect(error.code).toBe('conflict');
    expect(await coordinator.read(ID)).toStrictEqual({
      document: art('B', '#00ff00'),
      revision: b.revision,
    });
  });
});

describe('ArtworkCoordinator panel leases', () => {
  test('only one panel may write or draft a given artwork', async () => {
    const owner = connected('panel-a');
    const other = connected('panel-b');
    expect(
      coordinator.reportPanel(owner, { documentId: ID, dirty: false, revision: null }),
    ).toStrictEqual({
      writable: true,
    });
    expect(
      coordinator.reportPanel(other, { documentId: ID, dirty: false, revision: null }),
    ).toStrictEqual({
      writable: false,
    });
    expect((await rejection(coordinator.saveDraft(other, art('X'), null))).code).toBe('not_owner');
    expect(
      (await rejection(coordinator.save(art('X'), null, { kind: 'panel', panel: other }))).code,
    ).toBe('not_owner');
    expect((await rejection(coordinator.clearDraft(other, ID))).code).toBe('not_owner');

    coordinator.closePanel('panel-a');
    expect(
      coordinator.reportPanel(other, { documentId: ID, dirty: false, revision: null }).writable,
    ).toBe(true);
  });

  test('a disconnected owner keeps its lease until its panel closes', () => {
    const owner = connected('panel-a');
    coordinator.reportPanel(owner, { documentId: ID, dirty: true, revision: null });
    owner.connections = 0;
    const other = connected('panel-b');
    expect(
      coordinator.reportPanel(other, { documentId: ID, dirty: false, revision: null }).writable,
    ).toBe(false);
  });
});

describe('ArtworkCoordinator agent saves against an open panel', () => {
  async function ownedArtwork(): Promise<{ panel: PanelState; revision: string }> {
    const panel = connected('panel-a');
    coordinator.reportPanel(panel, { documentId: ID, dirty: false, revision: null });
    const saved = await coordinator.save(art('A'), null, { kind: 'panel', panel });
    return { panel, revision: saved.revision as string };
  }

  test('pauses the owner, commits after a clean ack, and notifies before resuming', async () => {
    const { panel, revision } = await ownedArtwork();
    const log: ArtworkEvent[] = [];
    autoAck(panel, false, log);
    // The heartbeat claims dirty; only the fresh ack decides.
    panel.dirty = true;
    const result = await coordinator.save(art('Agent', '#123456'), revision, { kind: 'agent' });
    expect(log.map((event) => event.type)).toStrictEqual(['pause', 'asset-changed', 'resume']);
    expect((await coordinator.read(ID)).revision).toBe(result.revision);
  });

  test('rejects when the fresh ack reports in-flight edits, even if the heartbeat said clean', async () => {
    const { panel, revision } = await ownedArtwork();
    const log: ArtworkEvent[] = [];
    autoAck(panel, true, log);
    const error = await rejection(coordinator.save(art('Agent'), revision, { kind: 'agent' }));
    expect(error.code).toBe('panel_dirty');
    expect(log.map((event) => event.type)).toStrictEqual(['pause', 'resume']);
    expect((await coordinator.read(ID)).document.name).toBe('A');
  });

  test('waits for every connected client of the owner panel; any dirty client blocks', async () => {
    const { panel, revision } = await ownedArtwork();
    autoAck(panel, false);
    autoAck(panel, true);
    expect(
      (await rejection(coordinator.save(art('Agent'), revision, { kind: 'agent' }))).code,
    ).toBe('panel_dirty');
  });

  test('a duplicate ack from one client cannot stand in for another client', async () => {
    const { panel, revision } = await ownedArtwork();
    let duplicate: unknown = null;
    coordinator.connect(panel, (event) => {
      if (event.type !== 'pause') return;
      const ack = { requestId: event.requestId, connection: event.connection, dirty: false };
      queueMicrotask(() => {
        coordinator.acknowledgePause(panel, { ...ack, documentId: event.id });
        try {
          coordinator.acknowledgePause(panel, { ...ack, documentId: event.id });
        } catch (error) {
          duplicate = error;
        }
      });
    });
    coordinator.connect(panel, () => undefined);
    const error = await rejection(coordinator.save(art('Agent'), revision, { kind: 'agent' }));
    expect(duplicate).toBeInstanceOf(CanvasFault);
    expect(error.code).toBe('panel_stale');
    expect((await coordinator.read(ID)).document.name).toBe('A');
  });

  test('a client disconnecting mid-pause fails the agent save closed', async () => {
    coordinator = new ArtworkCoordinator(files, { pauseTimeoutMs: 10_000 });
    const { panel, revision } = await ownedArtwork();
    const quiet = coordinator.connect(panel, (event) => {
      if (event.type === 'pause') queueMicrotask(() => quiet.close());
    });
    const started = Date.now();
    const error = await rejection(coordinator.save(art('Agent'), revision, { kind: 'agent' }));
    expect(error.code).toBe('panel_stale');
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(panel.connections).toBe(1);
  });

  test('rejects when the owner does not answer or is disconnected', async () => {
    const { panel, revision } = await ownedArtwork();
    expect(
      (await rejection(coordinator.save(art('Agent'), revision, { kind: 'agent' }))).code,
    ).toBe('panel_stale');
    panel.connections = 0;
    expect(
      (await rejection(coordinator.save(art('Agent'), revision, { kind: 'agent' }))).code,
    ).toBe('panel_stale');
    expect((await coordinator.read(ID)).document.name).toBe('A');
  });

  test('acks from another panel or for unknown requests are refused', async () => {
    const { panel } = await ownedArtwork();
    const other = connected('panel-b');
    let requestId = '';
    let connection = '';
    coordinator.connect(panel, (event) => {
      if (event.type === 'pause') ({ requestId, connection } = event);
    });
    const pending = coordinator.save(art('Agent'), (await coordinator.read(ID)).revision, {
      kind: 'agent',
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(() =>
      coordinator.acknowledgePause(other, { requestId, connection, dirty: false, documentId: ID }),
    ).toThrow(CanvasFault);
    expect(() =>
      coordinator.acknowledgePause(panel, {
        requestId,
        connection: 'not-a-connection',
        dirty: false,
        documentId: ID,
      }),
    ).toThrow(CanvasFault);
    expect((await rejection(pending)).code).toBe('panel_stale');
  });
});

describe('ArtworkCoordinator drafts', () => {
  test('agent writes preserve outstanding recovery drafts', async () => {
    const panel = connected('panel-a');
    coordinator.reportPanel(panel, { documentId: ID, dirty: true, revision: null });
    const saved = await coordinator.save(art('A'), null, { kind: 'panel', panel });
    await coordinator.saveDraft(panel, art('Draft', '#ff0000'), saved.revision);
    coordinator.closePanel('panel-a');
    await coordinator.save(art('Agent'), saved.revision, { kind: 'agent' });
    expect((await coordinator.readDraft(ID)).document.name).toBe('Draft');
  });

  test('a panel save clears only the draft that panel wrote', async () => {
    const panel = connected('panel-a');
    coordinator.reportPanel(panel, { documentId: ID, dirty: true, revision: null });
    await coordinator.saveDraft(panel, art('Draft'), null);
    const saved = await coordinator.save(art('A'), null, { kind: 'panel', panel });
    expect(saved.warning).toBeUndefined();
    expect(await files.read(ID, true)).toBeNull();

    // A recovery draft left by an earlier session is not this panel's draft.
    const earlier = JSON.stringify({ baseRevision: saved.revision, document: art('Crash') });
    await mkdir(join(root, 'pixel-art', '.drafts'), { recursive: true });
    await writeFile(join(root, 'pixel-art', '.drafts', `${ID}.pixel.json`), earlier);
    await coordinator.save(art('A2'), saved.revision, { kind: 'panel', panel });
    expect((await coordinator.readDraft(ID)).document.name).toBe('Crash');
  });

  test('draft cleanup failure after commit is a warning, not a failed save', async () => {
    const panel = connected('panel-a');
    coordinator.reportPanel(panel, { documentId: ID, dirty: true, revision: null });
    await coordinator.saveDraft(panel, art('Draft'), null);
    const remove = vi.spyOn(files, 'remove').mockRejectedValueOnce(new Error('EBUSY'));
    const saved = await coordinator.save(art('A'), null, { kind: 'panel', panel });
    remove.mockRestore();
    expect(saved.warning).toStrictEqual({
      key: 'draftNotRemoved',
      values: {},
      message: 'Saved, but its recovery draft could not be removed: EBUSY',
    });
    expect(await readFile(join(root, 'pixel-art', `${ID}.pixel.json`), 'utf8')).toBe(
      serializePixelDocument(art('A')),
    );
  });
});
