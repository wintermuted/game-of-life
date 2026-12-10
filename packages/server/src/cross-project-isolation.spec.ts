import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyCrossProjectIsolation, type IsolationClient } from './cross-project-isolation.js';

const consumer = {
  host: 'consumer.example.test',
  database: 'game_of_life',
  user: 'life_runtime',
  password: 'consumer-fixture',
};
const identity = {
  host: 'identity.example.test',
  database: 'identity',
  user: 'identity_runtime',
  password: 'identity-fixture',
};

test('independent endpoints must prove own access and reject both foreign credentials', async (): Promise<void> => {
  const seen: string[] = [];
  let closed = 0;
  const client: IsolationClient = (config) => ({
    async connect(): Promise<void> {
      seen.push(`${config.host}:${config.user}`);
      if (
        (config.host === consumer.host && config.user !== consumer.user) ||
        (config.host === identity.host && config.user !== identity.user)
      )
        throw Object.assign(new Error('fixture'), { code: '28P01' });
    },
    async query(text): Promise<void> {
      assert.equal(text, 'SELECT 1');
    },
    async end(): Promise<void> {
      closed++;
    },
  });
  await verifyCrossProjectIsolation(consumer, identity, client);
  assert.deepStrictEqual(seen, [
    `${consumer.host}:${consumer.user}`,
    `${identity.host}:${identity.user}`,
    `${identity.host}:${consumer.user}`,
    `${consumer.host}:${identity.user}`,
  ]);
  assert.equal(closed, 4);
});

test('network and own-auth failure never count as isolation', async (): Promise<void> => {
  for (const code of ['ECONNREFUSED', '28P01']) {
    const client: IsolationClient = () => ({
      async connect(): Promise<void> {
        throw Object.assign(new Error('must-not-leak-password'), { code });
      },
      async query(): Promise<void> {},
      async end(): Promise<void> {},
    });
    await assert.rejects(
      verifyCrossProjectIsolation(consumer, identity, client),
      (error: unknown): boolean => {
        assert.ok(error instanceof Error);
        assert.doesNotMatch(error.message, /must-not-leak-password/);
        return true;
      },
    );
  }
  await assert.rejects(verifyCrossProjectIsolation(consumer, { ...identity, host: consumer.host }));
  await assert.rejects(
    verifyCrossProjectIsolation(consumer, { ...identity, password: consumer.password }),
  );
});

test('both foreign probes reject network, missing database and unexpected admission', async (): Promise<void> => {
  for (const failingProbe of [3, 4]) {
    for (const code of ['ECONNREFUSED', '3D000', 'accepted']) {
      let probe = 0;
      const client: IsolationClient = () => ({
        async connect(): Promise<void> {
          probe++;
          if (probe < 3) return;
          if (probe !== failingProbe) throw Object.assign(new Error('fixture'), { code: '28P01' });
          if (code !== 'accepted') throw Object.assign(new Error('fixture'), { code });
        },
        async query(): Promise<void> {},
        async end(): Promise<void> {},
      });
      await assert.rejects(verifyCrossProjectIsolation(consumer, identity, client));
      assert.equal(probe, failingProbe);
    }
  }
});
