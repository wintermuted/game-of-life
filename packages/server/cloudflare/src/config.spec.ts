import assert from 'node:assert/strict';
import { test } from 'node:test';
import { containerEnvironment, forwardRequest, type RuntimeEnv } from './config.js';
import { workerFetch } from './worker.js';

function fixture(): RuntimeEnv {
  return {
    LIFE_CONFIG: {
      GAME_OF_LIFE_ORIGIN: 'https://life.example.test',
      GAME_OF_LIFE_ISSUER: 'https://identity.example.test/api/auth',
      GAME_OF_LIFE_CLIENT_ID: 'enrolled-client',
      PGHOST: 'pooled.example.test',
      PGDATABASE: 'life',
      PGUSER: 'life_runtime',
    },
    CONFIG_REVISION: 'approved-revision',
    GAME_OF_LIFE_CLIENT_SECRET: 'client-fixture',
    GAME_OF_LIFE_STORAGE_SECRET: 's'.repeat(43),
    GAME_OF_LIFE_EDGE_SECRET: 'e'.repeat(43),
    GAME_OF_LIFE_CLEANUP_SECRET: 'c'.repeat(43),
    PGPASSWORD: 'database-fixture',
  };
}

test('public health and wrong origins never reach the singleton; app responses receive HTTPS policy', async (): Promise<void> => {
  const calls: string[] = [];
  const env = {
    ...fixture(),
    LIFE: {
      getByName(name: string): { fetch(request: Request): Promise<Response> } {
        calls.push(name);
        return { fetch: async (): Promise<Response> => new Response('app') };
      },
    },
  };
  for (const url of [
    'https://life.example.test/health',
    'https://life.example.test/health?probe=1',
    'http://life.example.test/',
    'https://foreign.example.test/',
  ]) {
    const response = await workerFetch(new Request(url), env);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  assert.deepStrictEqual(calls, []);
  const response = await workerFetch(new Request('https://life.example.test/play'), env);
  assert.equal(await response.text(), 'app');
  assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepStrictEqual(calls, ['life']);
});

test('container environment admits only explicit hosted config and distinct managed credentials', (): void => {
  const env = fixture();
  const result = containerEnvironment(env);
  assert.equal(result.GAME_OF_LIFE_RUNTIME, 'hosted');
  assert.equal(result.PG_TLS, 'require');
  assert.equal(result.PGUSER, 'life_runtime');
  for (const key of [
    'LOCAL_IDENTITY_TEST',
    'PGPASSWORD',
    'MIGRATION_PASSWORD',
    'NODE_TLS_REJECT_UNAUTHORIZED',
  ]) {
    assert.throws(() =>
      containerEnvironment({ ...env, LIFE_CONFIG: { ...env.LIFE_CONFIG, [key]: '1' } }),
    );
  }
  for (const override of [
    { CONFIG_REVISION: '' },
    { GAME_OF_LIFE_CLIENT_SECRET: '' },
    { GAME_OF_LIFE_CLEANUP_SECRET: env.GAME_OF_LIFE_STORAGE_SECRET },
  ])
    assert.throws(() => containerEnvironment({ ...env, ...override }));
  for (const [key, value] of [
    ['GAME_OF_LIFE_ORIGIN', 'http://life.example.test'],
    ['GAME_OF_LIFE_ORIGIN', 'https://identity.example.test'],
    ['GAME_OF_LIFE_ISSUER', 'https://identity.example.test/api/auth?evil=1'],
    ['PGUSER', 'life_migrator'],
  ])
    assert.throws(() =>
      containerEnvironment({ ...env, LIFE_CONFIG: { ...env.LIFE_CONFIG, [key]: value } }),
    );
});

test('edge strips spoofable routing/identity headers but preserves browser and cleanup credentials', (): void => {
  const request = new Request('https://life.example.test/api/account-cleanup?x=1', {
    method: 'POST',
    headers: {
      Host: 'forged.test',
      Forwarded: 'host=forged.test',
      'X-Forwarded-Host': 'forged.test',
      'X-Forwarded-For': 'forged',
      'X-Forwarded-Proto': 'http',
      'X-Life-Ingress': 'forged',
      'X-Real-IP': 'forged',
      'CF-Connecting-IP': 'forged',
      Cookie: 'private-session',
      Authorization: 'Bearer cleanup-fixture',
      Origin: 'https://life.example.test',
    },
    body: '{}',
  });
  const forwarded = forwardRequest(request, 'https://life.example.test', 'edge-fixture');
  assert.equal(forwarded.url, 'http://container/api/account-cleanup?x=1');
  assert.equal(forwarded.headers.get('x-forwarded-host'), 'life.example.test');
  assert.equal(forwarded.headers.get('x-forwarded-proto'), 'https');
  assert.equal(forwarded.headers.get('x-life-ingress'), 'edge-fixture');
  for (const key of ['host', 'forwarded', 'x-forwarded-for', 'x-real-ip', 'cf-connecting-ip'])
    assert.equal(forwarded.headers.get(key), null);
  assert.equal(forwarded.headers.get('cookie'), 'private-session');
  assert.equal(forwarded.headers.get('authorization'), 'Bearer cleanup-fixture');
  assert.equal(forwarded.headers.get('origin'), 'https://life.example.test');
  assert.throws(() =>
    forwardRequest(new Request('https://evil.test'), 'https://life.example.test', 'edge-fixture'),
  );
});
