import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { snapshot, type BoardSnapshot } from '../src/boards.js';

export interface BoardReply {
  status: number;
  body: unknown;
}
export type BoardApi = (path: string, method?: string, payload?: unknown) => Promise<BoardReply>;

export function boardSnapshot(value: unknown): BoardSnapshot {
  assert.ok(value && typeof value === 'object');
  const { title, grid, rules, rulesLocked } = value as Record<string, unknown>;
  return snapshot({ title, grid, rules, rulesLocked });
}

export async function verifyEditorReplacement(
  readGrid: () => Promise<unknown>,
  load: () => Promise<void>,
  expected: BoardSnapshot['grid'],
): Promise<void> {
  assert.notDeepStrictEqual(await readGrid(), expected, 'Load must start from a different grid.');
  await load();
  assert.deepStrictEqual(await readGrid(), expected, 'Load must replace the editor grid.');
}

export async function verifyHostedBoards(
  owner: BoardApi,
  stranger: BoardApi,
  id: string,
  original: BoardSnapshot,
): Promise<void> {
  const path = `/api/boards/${id}`;
  assert.equal((await owner(path)).status, 200);
  const list = await stranger('/api/boards');
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.body));
  assert.ok(!list.body.some((entry: { id: string }) => entry.id === id));
  const newer = { ...original, title: original.title + ' updated', rulesLocked: true };
  for (const [method, payload] of [
    ['GET', undefined],
    ['PUT', { snapshot: newer, revision: 1 }],
    ['DELETE', { revision: 1 }],
  ] as const)
    assert.equal((await stranger(path, method, payload)).status, 404);
  const updated = await owner(path, 'PUT', { snapshot: newer, revision: 1 });
  assert.equal(updated.status, 200);
  assert.ok(updated.body && typeof updated.body === 'object' && 'revision' in updated.body);
  assert.equal(updated.body.revision, 2);
  assert.equal((await owner(path, 'PUT', { snapshot: original, revision: 1 })).status, 409);
  assert.deepStrictEqual((await owner(path)).body, updated.body);
  assert.deepStrictEqual(boardSnapshot(updated.body), newer);
  const importKey = randomBytes(32).toString('hex');
  const payload = { snapshot: { ...original, title: original.title + ' import' }, importKey };
  const imported = await owner('/api/boards/import', 'POST', payload);
  assert.equal(imported.status, 200);
  assert.ok(imported.body && typeof imported.body === 'object' && 'id' in imported.body);
  assert.equal(typeof imported.body.id, 'string');
  assert.match(String(imported.body.id), /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
  assert.notEqual(imported.body.id, id);
  assert.ok('revision' in imported.body);
  assert.equal(imported.body.revision, 1);
  assert.deepStrictEqual(boardSnapshot(imported.body), payload.snapshot);
  const importedPath = `/api/boards/${imported.body.id}`;
  const persisted = await owner(importedPath);
  assert.equal(persisted.status, 200);
  assert.deepStrictEqual(persisted.body, imported.body, 'Import must persist its returned record.');
  const retried = await owner('/api/boards/import', 'POST', payload);
  assert.equal(retried.status, 200);
  assert.deepStrictEqual(retried.body, imported.body, 'A repeated import must reuse its receipt.');
  assert.deepStrictEqual((await owner(importedPath)).body, imported.body);
  assert.equal(
    (
      await owner('/api/boards/import', 'POST', {
        ...payload,
        snapshot: newer,
      })
    ).status,
    409,
  );
  // Keep the approved fixture's boards for inspection; never mass-delete on failure.
}
