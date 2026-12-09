import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer, request as httpRequest } from 'node:http';
import { pool, type Settings } from './config.js';
import { Store, opaque, type Session } from './store.js';
import {
  BoardStore,
  BoardRequestError,
  snapshot,
  boardRequest,
  MAX_BOARD_REQUEST_BYTES,
} from './boards.js';

const keys = [
  'survival2',
  'survival3',
  'birth3',
  'birth6',
  'experimentalSpeciesCompetitionBirth',
  'experimentalSpeciesCompetitionDominantBirth',
  'experimentalSpeciesCompetitionTieBreakBirth',
  'death',
];
const rules = Object.fromEntries(
  keys.map((id) => [id, { id, name: id, description: '', enabled: true }]),
);
const data = snapshot({
  title: 'Colored board',
  grid: { '-1,2': '#abcdef' },
  rules,
  rulesLocked: false,
});
test('strict board snapshots preserve colors, empty grids and complete custom rules without accepting owner data', () => {
  assert.deepStrictEqual(snapshot(data), data);
  assert.deepStrictEqual(
    snapshot({
      ...data,
      grid: {},
      rules: { ...rules, lifeLikeProfile: { birth: [0, 6], survival: [8] } },
    }).grid,
    {},
  );
  for (const invalid of [
    { ...data, ownerId: 'attacker' },
    { ...data, grid: [] },
    { ...data, title: ' ' },
    { ...data, grid: { 'NaN,1': '#abcdef' } },
    { ...data, grid: { '9007199254740992,1': '#abcdef' } },
    { ...data, grid: { '1,1': true } },
    { ...data, rules: {} },
    { ...data, rules: { ...rules, lifeLikeProfile: { birth: [9], survival: [] } } },
  ])
    assert.throws(() => snapshot(invalid), BoardRequestError);
});
test(
  'durable owned revisions and authenticated HTTP boundaries against real PostgreSQL',
  { skip: !process.env.PGHOST },
  async () => {
    const database = pool();
    const namespace = opaque();
    const config: Settings = {
      app: 'a',
      origin: 'http://app-a.localhost',
      issuer: `https://${namespace}.example.com`,
      clientId: namespace,
      clientSecret: 'fixture',
      storageSecret: opaque(),
    };
    const identities = new Store(database, config);
    const boards = new BoardStore(database);
    const first: Session = {
      id: opaque(),
      userId: '',
      issuer: config.issuer,
      subject: 'one',
      sid: opaque(),
      accessToken: opaque(),
      csrf: opaque(),
      expires: Date.now() + 60000,
    };
    const second = { ...first, id: opaque(), subject: 'two', sid: opaque(), csrf: opaque() };
    let admitted: Session | undefined = first;
    let unavailable = false;
    const server = createServer(async (request, response) => {
      response.setHeader('Cache-Control', 'no-store');
      try {
        await boardRequest(request, response, config.origin, boards, async () => {
          if (unavailable) throw new Error('Authority outage');
          return admitted;
        });
      } catch (error) {
        response.writeHead(error instanceof BoardRequestError ? error.status : 503, {
          'Content-Type': 'application/json',
        });
        response.end(
          JSON.stringify({
            error: error instanceof BoardRequestError ? error.code : 'unavailable',
          }),
        );
      }
    });
    try {
      await identities.save(first, '', async (): Promise<boolean> => true);
      await identities.save(second, '', async (): Promise<boolean> => true);
      const migration = await database.query(
        'SELECT version FROM schema_migrations WHERE version=2',
      );
      assert.equal(migration.rowCount, 1);
      const created = await boards.save(first.userId, data);
      assert.equal(created.revision, 1);
      assert.deepStrictEqual(
        (await boards.list(first.userId)).map((entry) => entry.id),
        [created.id],
      );
      assert.deepStrictEqual(await boards.list(second.userId), []);
      await assert.rejects(boards.get(second.userId, created.id), { status: 404 });
      await assert.rejects(boards.save(second.userId, data, created.id, 1), { status: 404 });
      const saves = await Promise.allSettled([
        boards.save(first.userId, { ...data, title: 'device one' }, created.id, 1),
        boards.save(first.userId, { ...data, title: 'device two' }, created.id, 1),
      ]);
      assert.equal(saves.filter((entry) => entry.status === 'fulfilled').length, 1);
      const rejected = saves.find((entry) => entry.status === 'rejected');
      assert.ok(rejected && rejected.status === 'rejected' && rejected.reason.status === 409);
      const newer = await boards.get(first.userId, created.id);
      assert.equal(newer.revision, 2);
      await assert.rejects(boards.save(first.userId, data, created.id, 1), { status: 409 });
      assert.deepStrictEqual(await new BoardStore(database).get(first.userId, created.id), newer);
      await assert.rejects(
        database.query('UPDATE boards SET user_id=$1 WHERE id=$2', [second.userId, created.id]),
      );
      await assert.rejects(database.query('DELETE FROM boards WHERE id=$1', [created.id]));
      await assert.rejects(database.query('CREATE TABLE board_escape (id text)'));
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const { port } = address;
      async function api(
        path: string,
        method = 'GET',
        body?: unknown,
        csrf = first.csrf,
        origin = config.origin,
      ): Promise<Response> {
        return fetch(`http://127.0.0.1:${port}${path}`, {
          method,
          headers: { Origin: origin, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
          ...(body ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
        });
      }
      assert.equal((await api('/api/boards')).headers.get('cache-control'), 'no-store');
      assert.equal(
        (await api('/api/boards', 'POST', { snapshot: data, ownerId: second.userId })).status,
        400,
      );
      assert.equal(
        (await api('/api/boards', 'POST', { snapshot: data }, first.csrf, 'https://attacker.test'))
          .status,
        403,
      );
      assert.equal((await api('/api/boards', 'POST', { snapshot: data }, 'wrong')).status, 403);
      assert.equal((await api('/api/boards', 'POST', '{')).status, 400);
      assert.equal(
        (await api('/api/boards', 'POST', 'x'.repeat(MAX_BOARD_REQUEST_BYTES + 1))).status,
        413,
      );
      const boundary = { snapshot: { ...data, title: 'Boundary board' } };
      boundary.snapshot.title += ' '.repeat(
        MAX_BOARD_REQUEST_BYTES - Buffer.byteLength(JSON.stringify(boundary)),
      );
      const accepted = await api('/api/boards', 'POST', boundary);
      assert.equal(
        accepted.status,
        201,
        'A valid request at the exact safety boundary is accepted.',
      );
      assert.equal((await accepted.json()).title, 'Boundary board');
      const chunked = await new Promise<number>((resolve, reject) => {
        const request = httpRequest(
          {
            host: '127.0.0.1',
            port,
            path: '/api/boards',
            method: 'POST',
            headers: {
              Origin: config.origin,
              'X-CSRF-Token': first.csrf,
              'Content-Type': 'application/json',
              'Transfer-Encoding': 'chunked',
            },
          },
          (response) => {
            response.resume();
            response.on('end', () => resolve(response.statusCode ?? 0));
          },
        );
        request.on('error', reject);
        request.write(Buffer.alloc(MAX_BOARD_REQUEST_BYTES, 'x'));
        request.end('x');
      });
      assert.equal(
        chunked,
        413,
        'Chunked over-bound bodies return an explicit rejection, not a reset.',
      );
      assert.equal(
        (await api(`/api/boards/${created.id}`, 'PUT', { snapshot: data, revision: 1 })).status,
        409,
      );
      const imported = await api('/api/boards/import', 'POST', {
        snapshot: data,
        importKey: 'a'.repeat(64),
      });
      assert.equal(imported.status, 200);
      const copy = await imported.json();
      const retries = await Promise.all([
        api('/api/boards/import', 'POST', { snapshot: data, importKey: 'a'.repeat(64) }),
        api('/api/boards/import', 'POST', { snapshot: data, importKey: 'a'.repeat(64) }),
      ]);
      for (const retry of retries) assert.deepStrictEqual(await retry.json(), copy);
      const advanced = await boards.save(
        first.userId,
        { ...data, title: 'Newer copy' },
        copy.id,
        1,
      );
      assert.deepStrictEqual(
        await (
          await api('/api/boards/import', 'POST', { snapshot: data, importKey: 'a'.repeat(64) })
        ).json(),
        advanced,
        'Retry must not replace newer account content.',
      );
      const altered = await api('/api/boards/import', 'POST', {
        snapshot: { ...data, title: 'Different content' },
        importKey: 'a'.repeat(64),
      });
      assert.equal(altered.status, 409);
      assert.equal((await altered.json()).error, 'import_conflict');
      assert.equal(
        (await api('/api/boards/import', 'POST', { snapshot: data, importKey: 'x' })).status,
        400,
      );
      assert.equal(
        (
          await api('/api/boards/import', 'POST', {
            snapshot: data,
            importKey: 'b'.repeat(64),
            userId: second.userId,
          })
        ).status,
        400,
      );
      assert.equal((await api(`/api/boards/${copy.id}`, 'DELETE', { revision: 1 })).status, 409);
      assert.equal(
        (
          await api(
            `/api/boards/${copy.id}`,
            'DELETE',
            { revision: 2 },
            first.csrf,
            'https://attacker.test',
          )
        ).status,
        403,
      );
      assert.equal(
        (await api(`/api/boards/${copy.id}`, 'DELETE', { revision: 2 }, 'wrong')).status,
        403,
      );
      assert.equal((await api(`/api/boards/${copy.id}`, 'DELETE', {})).status, 400);
      assert.equal((await api(`/api/boards/${copy.id}`, 'DELETE', { revision: 2 })).status, 200);
      assert.equal(
        (await api(`/api/boards/${copy.id}`, 'DELETE', { revision: 2 })).status,
        200,
        'Lost delete responses can be retried.',
      );
      assert.equal((await api(`/api/boards/${copy.id}`)).status, 404);
      await assert.rejects(boards.save(first.userId, data, copy.id, 2), { status: 404 });
      assert.equal(
        (await boards.list(first.userId)).some((entry) => entry.id === copy.id),
        false,
      );
      const erased = await database.query('SELECT snapshot FROM boards WHERE id=$1', [copy.id]);
      assert.equal(
        erased.rows[0].snapshot,
        null,
        'Deletion erases content, retaining only the receipt.',
      );
      assert.equal(
        (await api('/api/boards/import', 'POST', { snapshot: data, importKey: 'a'.repeat(64) }))
          .status,
        410,
        'An import retry cannot resurrect a deleted copy.',
      );
      admitted = second;
      assert.equal(
        (await api(`/api/boards/${created.id}`, 'DELETE', { revision: 2 }, second.csrf)).status,
        404,
      );
      assert.equal(
        (await api(`/api/boards/${copy.id}`, 'DELETE', { revision: 2 }, second.csrf)).status,
        404,
      );
      const otherCopy = await api(
        '/api/boards/import',
        'POST',
        { snapshot: data, importKey: 'a'.repeat(64) },
        second.csrf,
      );
      assert.equal(otherCopy.status, 200);
      assert.notEqual(
        (await otherCopy.json()).id,
        copy.id,
        'Import receipts are isolated by account.',
      );
      assert.equal(
        (await api(`/api/boards/${created.id}`, 'GET', undefined, second.csrf)).status,
        404,
      );
      assert.equal(
        (
          await api(
            `/api/boards/${created.id}`,
            'PUT',
            { snapshot: data, revision: 2 },
            second.csrf,
          )
        ).status,
        404,
      );
      assert.equal(
        (await api('/api/boards')).status,
        403,
        'An old account-bound CSRF cannot be reused after switching.',
      );
      admitted = undefined;
      assert.equal((await api('/api/boards')).status, 401);
      admitted = first;
      unavailable = true;
      assert.equal((await api('/api/boards')).status, 503);
      unavailable = false;
      assert.equal((await api(`/api/boards/${created.id}`)).status, 200);
      assert.deepStrictEqual(await boards.get(first.userId, created.id), newer);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await database.query('DELETE FROM app_sessions WHERE issuer=$1', [config.issuer]);
      await database.end();
    }
  },
);
