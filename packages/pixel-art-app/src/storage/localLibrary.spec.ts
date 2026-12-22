import {
  MAX_DOCUMENT_JSON_LENGTH,
  applyPixels,
  createPixelDocument,
  serializePixelDocument,
  withIdentity,
} from '../domain';
import { LocalPixelLibrary } from './localLibrary';
import { BrowserArtworkStore } from './store';
import { MemoryStorage } from '../test/memoryStorage';

const original = createPixelDocument({ id: 'doc-00000001', name: 'Art', width: 3, height: 2 });

function paint(color: string) {
  return applyPixels(original, 0, [{ x: 0, y: 0, color }]);
}

describe('browser artwork store', () => {
  let storage: MemoryStorage;
  let store: BrowserArtworkStore;

  beforeEach(() => {
    storage = new MemoryStorage();
    store = new BrowserArtworkStore(new LocalPixelLibrary(storage));
  });

  test('saves, lists and reopens exact artwork with a new revision each save', async () => {
    const created = await store.save(original, { expectedRevision: null });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const listing = await store.list();
    expect(listing.ok && listing.value.entries).toStrictEqual([
      { id: original.id, name: 'Art', width: 3, height: 2 },
    ]);
    const reopened = await store.load(original.id);
    expect(reopened.ok && reopened.value).toStrictEqual(created.value);
    const updated = await store.save(paint('#ff0000'), {
      expectedRevision: created.value.revision,
    });
    expect(updated.ok && updated.value.revision).not.toBe(created.value.revision);
  });

  test('refuses create-only saves over existing artwork and stale revisions', async () => {
    const first = await store.save(original, { expectedRevision: null });
    const duplicate = await store.save(paint('#00ff00'), { expectedRevision: null });
    expect(duplicate).toMatchObject({ ok: false, code: 'conflict' });
    const second = await store.save(paint('#0000ff'), {
      expectedRevision: first.ok ? first.value.revision : null,
    });
    expect(second.ok).toBe(true);
    const stale = await store.save(paint('#00ff00'), {
      expectedRevision: first.ok ? first.value.revision : null,
    });
    expect(stale).toMatchObject({ ok: false, code: 'conflict' });
    const current = await store.load(original.id);
    expect(current.ok && current.value.document.frames[0].pixels[0]).toBe('#0000ff');
  });

  test('stale draft A-prime cannot overwrite external save B after recovery', async () => {
    const savedA = await store.save(paint('#aa0000'), { expectedRevision: null });
    if (!savedA.ok) throw new Error(savedA.error);
    const draftA = paint('#aa00ff');
    await store.saveDraft(draftA, savedA.value.revision);

    // Another tab saves B over A.
    const savedB = await store.save(paint('#bbbbbb'), { expectedRevision: savedA.value.revision });
    if (!savedB.ok) throw new Error(savedB.error);
    await store.saveDraft(draftA, savedA.value.revision);

    const recovered = await store.loadDraft(original.id);
    if (!recovered.ok) throw new Error(recovered.error);
    expect(recovered.value.revision).toBe(savedA.value.revision);
    expect(recovered.value.document.frames[0].pixels[0]).toBe('#aa00ff');
    const attempt = await store.save(recovered.value.document, {
      expectedRevision: recovered.value.revision,
    });
    expect(attempt).toMatchObject({ ok: false, code: 'conflict' });
    const onDisk = await store.load(original.id);
    expect(onDisk.ok && onDisk.value).toStrictEqual(savedB.value);
  });

  test('reports quota failures without losing the in-memory document', async () => {
    storage.failWrites = true;
    const document = paint('#ff0000');
    const result = await store.save(document, { expectedRevision: null });
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/storage is full/) });
    expect(document.frames[0].pixels[0]).toBe('#ff0000');
    storage.failWrites = false;
    expect((await store.save(document, { expectedRevision: null })).ok).toBe(true);
  });

  test('skips corrupt or mismatched entries instead of failing the whole listing', async () => {
    await store.save(original, { expectedRevision: null });
    storage.items.set('pixel-art:v1:doc:broken-0001', '{not json');
    storage.items.set(
      'pixel-art:v1:doc:other-00001',
      storage.getItem(`pixel-art:v1:doc:${original.id}`) as string,
    );
    const listing = await store.list();
    expect(listing.ok && listing.value.entries.map((entry) => entry.id)).toStrictEqual([
      original.id,
    ]);
    expect(listing.ok && listing.value.invalidKeys.sort()).toStrictEqual([
      'pixel-art:v1:doc:broken-0001',
      'pixel-art:v1:doc:other-00001',
    ]);
  });

  test('clears a draft once its artwork saves successfully', async () => {
    await store.saveDraft(original, null);
    expect((await store.listDrafts()).ok).toBe(true);
    await store.save(original, { expectedRevision: null });
    const drafts = await store.listDrafts();
    expect(drafts.ok && drafts.value.entries).toStrictEqual([]);
  });

  test('reports missing artwork and drafts as messages to translate', async () => {
    const artwork = await store.load(original.id);
    const draft = await store.loadDraft(original.id);
    expect(!artwork.ok && artwork.localized?.key).toBe('artworkNotFound');
    expect(!draft.ok && draft.localized?.key).toBe('draftNotFound');
    expect(!draft.ok && draft.localized?.values).toStrictEqual({ id: original.id });
  });

  test.each([
    ['too large', () => ' '.repeat(MAX_DOCUMENT_JSON_LENGTH + 201), 'storedTooLarge'],
    ['not JSON', () => '{not json', 'storedMalformed'],
    ['not an object', () => 'null', 'storedMalformed'],
    ['unknown fields', () => '{"revision":null,"document":{},"x":1}', 'storedUnknownFields'],
    ['a malformed revision', () => '{"revision":"Not A Revision","document":{}}', 'storedRevision'],
    ['an invalid document', () => '{"revision":null,"document":{}}', 'invalidDocument'],
    [
      'another artwork',
      () =>
        `{"revision":null,"document":${serializePixelDocument(withIdentity(original, 'other-0001', 'Art'))}}`,
      'storedIdMismatch',
    ],
  ])('reports a stored entry that is %s as a message to translate', async (_label, text, key) => {
    storage.items.set(`pixel-art:v1:doc:${original.id}`, text());
    const result = await store.load(original.id);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.localized?.key).toBe(key);
  });
});
