import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { Pool } from 'pg';
import { pool, type Settings } from './config.js';
import { Store, opaque, type Session } from './store.js';
import { BoardStore, snapshot } from './boards.js';
import {
  accountBinding,
  cleanupAccount,
  cleanupEndpoint,
  CleanupRequestError,
} from './account-cleanup.js';

function fixture(): Settings {
  return {
    app: 'a',
    origin: 'http://app-a.localhost',
    issuer: `https://${opaque()}.example.com/api/auth`,
    clientId: opaque(),
    clientSecret: opaque(),
    storageSecret: opaque(),
  };
}
function session(config: Settings, subject = opaque()): Session {
  return {
    id: opaque(),
    sid: opaque(),
    userId: '',
    issuer: config.issuer,
    subject,
    accessToken: opaque(),
    csrf: opaque(),
    expires: Date.now() + 60000,
  };
}
function request(config: Settings, subject: string): Record<string, unknown> {
  return {
    version: 1,
    operationId: randomUUID(),
    issuer: config.issuer,
    subject,
    requestedAt: new Date().toISOString(),
  };
}
const allowed = async (): Promise<boolean> => true;
const data = snapshot({
  title: 'Private content',
  grid: { '0,0': '#abcdef' },
  rulesLocked: false,
  rules: Object.fromEntries(
    [
      'survival2',
      'survival3',
      'birth3',
      'birth6',
      'experimentalSpeciesCompetitionBirth',
      'experimentalSpeciesCompetitionDominantBirth',
      'experimentalSpeciesCompetitionTieBreakBirth',
      'death',
    ].map((id) => [id, { id, name: id, description: '', enabled: true }]),
  ),
});
function gate(): {
  entered: Promise<void>;
  start: () => void;
  wait: Promise<void>;
  release: () => void;
} {
  let start = (): void => {};
  let release = (): void => {};
  const entered = new Promise<void>((resolve): void => {
    start = resolve;
  });
  const wait = new Promise<void>((resolve): void => {
    release = resolve;
  });
  return { entered, start, wait, release };
}

test('cleanup HTTP authenticates dedicated bearer before strict bounded parsing', async (): Promise<void> => {
  const config = fixture();
  // Invalid requests must never acquire a database connection.
  const database = new Pool();
  let failure: Error = new Error('Unexpected database use');
  database.connect = async (): Promise<never> => {
    throw failure;
  };
  const store = new Store(database, config);
  const secret = opaque();
  let enrolled: string | undefined = secret;
  const server = createServer(async (req, res): Promise<void> => {
    await cleanupEndpoint(req, res, store, enrolled);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/api/account-cleanup`;
  const valid = request(config, 'subject');
  const send = async (
    value: unknown,
    bearer = `Bearer ${secret}`,
    type = 'application/json',
  ): Promise<number> =>
    (
      await fetch(url, {
        method: 'POST',
        headers: { authorization: bearer, 'content-type': type },
        body: JSON.stringify(value),
      })
    ).status;
  try {
    assert.equal(await send(valid, ''), 401);
    assert.equal(await send(valid, `Bearer ${config.clientSecret}`), 401);
    assert.equal(await send(valid, `Bearer ${secret}-wrong`), 401);
    assert.equal(await send(valid, `Bearer ${secret}`, 'text/plain'), 400);
    for (const invalid of [
      { ...valid, issuer: config.issuer + '/' },
      { ...valid, subject: '' },
      { ...valid, subject: '\0' },
      { ...valid, version: 2 },
      { ...valid, userId: 'arbitrary-id' },
      { ...valid, application: 'other' },
      { ...valid, operationId: 'not-a-uuid' },
      { ...valid, requestedAt: '2026-02-31T00:00:00.000Z' },
      { ...valid, subject: 'x'.repeat(5000) },
      {},
    ])
      assert.equal(await send(invalid), 400);
    assert.equal(
      (
        await fetch(url, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${secret}`,
            'content-type': 'application/json',
          },
          body: '{invalid',
        })
      ).status,
      400,
    );
    assert.equal(
      (await fetch(url, { headers: { authorization: `Bearer ${secret}` } })).status,
      405,
    );
    assert.equal(await send(valid), 503, 'A dependency failure cannot acknowledge completion');
    failure = new CleanupRequestError(409, 'Cleanup operation binding conflict.');
    assert.equal(await send(valid), 409, 'Both listener dispatchers preserve permanent conflicts');
    enrolled = undefined;
    assert.equal(await send(valid), 503, 'Missing enrollment fails closed');
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await database.end();
  }
});

test(
  'scheduled pruning erases expired pseudonymous acknowledgments and sid tombstones only',
  { skip: !process.env.PGHOST },
  async (): Promise<void> => {
    const db = pool();
    const config = fixture();
    const store = new Store(db, config);
    const expired = randomUUID();
    const retained = request(config, opaque());
    const sid = opaque();
    try {
      await db.query(
        `INSERT INTO account_cleanup (operation_id,binding,completed_at)
       VALUES ($1,$2,clock_timestamp()-interval '31 days')`,
        [expired, accountBinding(config, config.issuer, opaque())],
      );
      await db.query(
        `INSERT INTO revoked_sids (issuer,client_id,sid,expires_at)
       VALUES ($1,$2,$3,clock_timestamp()-interval '1 second')`,
        [config.issuer, config.clientId, sid],
      );
      await cleanupAccount(store, retained);
      await store.logout(opaque(), 'retained-' + sid, Date.now() + 60000);
      await store.prune();
      assert.equal(
        (await db.query('SELECT 1 FROM account_cleanup WHERE operation_id=$1', [expired])).rowCount,
        0,
      );
      assert.equal(
        (
          await db.query('SELECT 1 FROM account_cleanup WHERE operation_id=$1', [
            retained.operationId,
          ])
        ).rowCount,
        1,
      );
      assert.equal(
        (
          await db.query('SELECT 1 FROM revoked_sids WHERE issuer=$1 AND sid=$2', [
            config.issuer,
            sid,
          ])
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await db.query('SELECT 1 FROM revoked_sids WHERE issuer=$1 AND sid=$2', [
            config.issuer,
            'retained-' + sid,
          ])
        ).rowCount,
        1,
      );
    } finally {
      await db.end();
    }
  },
);

test(
  'atomic cleanup purges only exact identity, fences retries and survives restart',
  { skip: !process.env.PGHOST },
  async (): Promise<void> => {
    const db = pool();
    const config = fixture();
    const store = new Store(db, config);
    const boards = new BoardStore(db);
    const owner = session(config);
    const other = session(config);
    const differentIssuer = session({ ...config, issuer: config.issuer + '/other' }, owner.subject);
    const operation = request(config, owner.subject);
    try {
      for (const current of [owner, other, differentIssuer]) await store.save(current, '', allowed);
      const secondDevice = { ...owner, id: opaque(), sid: opaque() };
      await store.save(secondDevice, '', allowed);
      const live = await boards.save(owner.userId, data);
      const imported = await boards.import(owner.userId, 'a'.repeat(64), data);
      const deleted = await boards.import(owner.userId, 'b'.repeat(64), data);
      await boards.remove(owner.userId, deleted.id, deleted.revision);
      const untouched = await boards.save(other.userId, data);
      const distinct = await boards.save(differentIssuer.userId, data);
      const results = await Promise.all([
        cleanupAccount(store, operation),
        cleanupAccount(store, operation),
      ]);
      assert.deepStrictEqual(results, [operation.operationId, operation.operationId]);
      const restarted = new Store(db, config);
      assert.equal(await cleanupAccount(restarted, operation), operation.operationId);
      for (const table of ['boards', 'app_sessions']) {
        assert.equal(
          (await db.query(`SELECT 1 FROM ${table} WHERE user_id=$1`, [owner.userId])).rowCount,
          0,
        );
      }
      assert.equal(
        (await db.query('SELECT 1 FROM app_users WHERE id=$1', [owner.userId])).rowCount,
        0,
      );
      assert.equal(await store.get(secondDevice.id), undefined);
      assert.equal(await store.admit(owner.id, allowed), undefined);
      assert.equal(await store.save({ ...owner, id: opaque() }, '', allowed), false);
      await assert.rejects(cleanupAccount(store, { ...operation, subject: other.subject }), {
        status: 409,
      });
      await assert.rejects(
        cleanupAccount(new Store(db, { ...config, clientId: 'other-app' }), operation),
        { status: 409 },
      );
      await assert.rejects(boards.save(owner.userId, data), { code: '23503' });
      await assert.rejects(boards.import(owner.userId, 'a'.repeat(64), data), { code: '23503' });
      await assert.rejects(boards.save(owner.userId, data, live.id, 1), { status: 404 });
      await assert.rejects(boards.remove(owner.userId, imported.id, 1), { status: 404 });
      assert.equal((await boards.get(other.userId, untouched.id)).title, data.title);
      assert.equal((await boards.get(differentIssuer.userId, distinct.id)).title, data.title);
      const ack = (
        await db.query('SELECT * FROM account_cleanup WHERE operation_id=$1', [
          operation.operationId,
        ])
      ).rows[0];
      assert.deepStrictEqual(Object.keys(ack).sort(), ['binding', 'completed_at', 'operation_id']);
      assert.equal(ack.binding, accountBinding(config, owner.issuer, owner.subject));
      assert.ok(!JSON.stringify(ack).includes(owner.subject));
      const unknown = session(config);
      await cleanupAccount(store, request(config, unknown.subject));
      assert.equal(
        await store.save(unknown, '', allowed),
        false,
        'Unknown-subject cleanup is fenced too',
      );
    } finally {
      await db.end();
    }
  },
);

test(
  'purge serializes in-flight admission and board writes; failed purge rolls back',
  { skip: !process.env.PGHOST },
  async (): Promise<void> => {
    const db = pool();
    const config = fixture();
    const store = new Store(db, config);
    const boards = new BoardStore(db);
    try {
      const owner = session(config);
      const paused = gate();
      const admission = store.save(owner, '', async (): Promise<boolean> => {
        paused.start();
        await paused.wait;
        return true;
      });
      await paused.entered;
      const operation = request(config, owner.subject);
      const purging = cleanupAccount(store, operation);
      paused.release();
      assert.equal(await admission, true);
      await purging;
      assert.equal(await store.get(owner.id), undefined);
      assert.equal(await store.save({ ...owner, id: opaque() }, '', allowed), false);
      const activeOwner = session(config);
      await store.save(activeOwner, '', allowed);
      const board = await boards.save(activeOwner.userId, data);
      const connection = await db.connect();
      await connection.query('BEGIN');
      await connection.query('UPDATE boards SET revision=revision+1 WHERE id=$1', [board.id]);
      const remove = cleanupAccount(store, request(config, activeOwner.subject));
      await connection.query('COMMIT');
      connection.release();
      await remove;
      await assert.rejects(boards.save(activeOwner.userId, data, board.id, 2), { status: 404 });
      assert.equal((await db.query('SELECT 1 FROM boards WHERE id=$1', [board.id])).rowCount, 0);

      const rollbackOwner = session(config);
      await store.save(rollbackOwner, '', allowed);
      await boards.import(rollbackOwner.userId, 'c'.repeat(64), data);
      const failed = request(config, rollbackOwner.subject);
      const original = store.atomic.bind(store);
      store.atomic = async (work) =>
        original(async (client) => {
          await work(client);
          throw new Error('Injected crash before commit');
        });
      await assert.rejects(cleanupAccount(store, failed), /Injected crash/);
      store.atomic = original;
      assert.equal((await boards.list(rollbackOwner.userId)).length, 1);
      assert.ok(await store.get(rollbackOwner.id));
      assert.equal(
        (
          await db.query('SELECT 1 FROM account_cleanup WHERE operation_id=$1', [
            failed.operationId,
          ])
        ).rowCount,
        0,
      );
      await cleanupAccount(store, failed);
      assert.equal((await boards.list(rollbackOwner.userId)).length, 0);

      // After retention, authority is still checked under the account lock.
      const neverAdmitted = session(config);
      let checks = 0;
      assert.equal(
        await store.save(neverAdmitted, '', async (): Promise<boolean> => {
          checks++;
          return false;
        }),
        false,
      );
      assert.equal(checks, 1);
      assert.equal(
        (await db.query('SELECT 1 FROM app_users WHERE subject=$1', [neverAdmitted.subject]))
          .rowCount,
        0,
      );
    } finally {
      await db.end();
    }
  },
);
