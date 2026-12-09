import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pool, digest, type Settings } from './config.js';
import { Store, opaque, type Session, type Transaction } from './store.js';

test(
  'PostgreSQL atomic consumption, immutable mapping, ownership, replay and revocation races',
  { skip: !process.env.PGHOST },
  async (): Promise<void> => {
    const database = pool();
    const namespace = opaque();
    const config: Settings = {
      app: 'a',
      origin: 'http://app-a.localhost',
      issuer: `https://${namespace}.example.com/api/auth`,
      clientId: namespace,
      clientSecret: 'fixture',
      storageSecret: opaque(),
    };
    const store = new Store(database, config);
    const other = new Store(database, { ...config, clientId: namespace + '-other' });
    const transaction: Transaction = {
      purpose: 'login',
      state: opaque(),
      nonce: opaque(),
      verifier: opaque(),
      expires: Date.now() + 10000,
      returnPath: '/',
    };
    const flow = opaque();
    try {
      await store.transaction(flow, transaction);
      const outcomes = await Promise.all([store.consume(flow), store.consume(flow)]);
      assert.equal(outcomes.filter(Boolean).length, 1);
      assert.deepStrictEqual(outcomes.find(Boolean), transaction);
      assert.equal(await store.consume(flow), undefined);
      const expired = opaque();
      await assert.rejects(store.transaction(expired, { ...transaction, expires: Date.now() - 1 }));
      await assert.rejects(
        store.transaction(expired, { ...transaction, expires: Date.now() + 700000 }),
      );
      assert.equal(await store.consume(expired), undefined);
      const first: Session = {
        id: opaque(),
        sid: namespace,
        subject: 'immutable-subject',
        issuer: config.issuer,
        userId: '',
        accessToken: opaque(),
        expires: Date.now() + 60000,
        csrf: opaque(),
      };
      await store.save(first, '', async (): Promise<boolean> => true);
      const second = {
        ...first,
        id: opaque(),
        sid: namespace + '-device',
        username: 'fixture-player',
      };
      await store.save(second, '', async (): Promise<boolean> => true);
      assert.equal(second.userId, first.userId);
      assert.deepStrictEqual(await store.get(first.id), first);
      assert.deepStrictEqual(await store.get(second.id), second);
      assert.equal(await other.get(first.id), undefined);
      const row = (
        await database.query('SELECT id, encrypted FROM app_sessions WHERE id=$1', [
          digest(second.id),
        ])
      ).rows[0];
      assert.notEqual(row.id, second.id);
      assert.ok(!row.encrypted.includes(second.accessToken));
      assert.ok(!row.encrypted.includes(second.username));
      const wrongKey = new Store(database, { ...config, storageSecret: opaque() });
      await assert.rejects(wrongKey.get(first.id));
      await assert.rejects(
        database.query('UPDATE app_users SET subject=$1 WHERE id=$2', ['changed', first.userId]),
      );
      await assert.rejects(
        store.admit(second.id, async (): Promise<boolean> => {
          throw new Error('authority outage');
        }),
      );
      assert.ok(
        await store.get(second.id),
        'Outage must roll back without discarding valid session.',
      );
      const replay = opaque();
      const logout = await Promise.all([
        store.logout(replay, first.sid, Date.now() + 120000),
        store.logout(replay, first.sid, Date.now() + 120000),
      ]);
      assert.deepStrictEqual(logout.sort(), [false, true]);
      assert.equal(await store.get(first.id), undefined);
      assert.ok(await store.get(second.id));
      await assert.rejects(
        store.save({ ...first, id: opaque() }, '', async (): Promise<boolean> => true),
        /revoked/,
      );
      assert.equal(await store.admit(second.id, async (): Promise<boolean> => false), undefined);
      assert.equal(await store.get(second.id), undefined);
      const rotated = { ...first, sid: namespace + '-rotate', id: opaque() };
      await store.save(rotated, '', async (): Promise<boolean> => true);
      const replacement = { ...rotated, id: opaque() };
      await store.save(replacement, rotated.id, async (): Promise<boolean> => true);
      assert.equal(await store.get(rotated.id), undefined);
      assert.ok(await store.get(replacement.id));
      const observed: string[] = [];
      await Promise.all(
        [0, 1, 2].map(() =>
          store.admit(replacement.id, async (current): Promise<boolean> => {
            observed.push(current.accessToken);
            current.accessToken += '-rotated';
            current.expires += 1000;
            return true;
          }),
        ),
      );
      assert.deepStrictEqual(observed, [
        replacement.accessToken,
        replacement.accessToken + '-rotated',
        replacement.accessToken + '-rotated-rotated',
      ]);
      assert.equal(
        (await store.get(replacement.id))?.accessToken,
        replacement.accessToken + '-rotated-rotated-rotated',
      );
      let release: () => void = (): void => {};
      let started: () => void = (): void => {};
      const gate = new Promise<void>((resolve): void => {
        release = resolve;
      });
      const entered = new Promise<void>((resolve): void => {
        started = resolve;
      });
      const admitted = store.admit(replacement.id, async (): Promise<boolean> => {
        started();
        await gate;
        return true;
      });
      await entered;
      const revoking = store.logout(opaque(), replacement.sid, Date.now() + 120000);
      release();
      assert.ok(
        await admitted,
        'Already-admitted work may finish before logout acquires the lock.',
      );
      await revoking;
      assert.equal(
        await store.admit(replacement.id, async (): Promise<boolean> => true),
        undefined,
      );
    } finally {
      await database.query('DELETE FROM app_sessions WHERE issuer=$1', [config.issuer]);
      await database.query('DELETE FROM logout_replay WHERE issuer=$1', [config.issuer]);
      await database.query('DELETE FROM revoked_sids WHERE issuer=$1', [config.issuer]);
      await database.end();
    }
  },
);
