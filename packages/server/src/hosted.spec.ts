import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { hostedMode, hostedRuntime, trustedIngress } from './hosted.js';
import { forwardRequest } from '../cloudflare/src/config.js';
import { cleanupSecret } from './account-cleanup.js';

const env = {
  GAME_OF_LIFE_RUNTIME: 'hosted',
  GAME_OF_LIFE_EDGE_SECRET: 'e'.repeat(43),
  GAME_OF_LIFE_ASSETS: '/app/public',
  PG_TLS: 'require',
};

test('managed cleanup credentials remain strict and cannot silently fall back to a file', async (): Promise<void> => {
  const secret = 'c'.repeat(43);
  assert.equal(await cleanupSecret(undefined, secret), secret);
  await assert.rejects(cleanupSecret(undefined, 'short'));
  await assert.rejects(cleanupSecret(undefined, ''));
  await assert.rejects(cleanupSecret('must-not-read-this-file', secret));
});

test('hosted runtime fails closed on mixed local, credential-file or insecure transport options', (): void => {
  assert.equal(hostedMode({}), false);
  assert.throws(() => hostedMode({ GAME_OF_LIFE_RUNTIME: 'unknown' }));
  assert.ok(hostedRuntime(env));
  for (const key of [
    'LOCAL_IDENTITY_TEST',
    'LOCAL_UI_ORIGIN',
    'LOCAL_SESSION_RENEWAL',
    'CLIENT_FILE',
    'PGPASSWORD_FILE',
    'MIGRATION_PASSWORD_FILE',
    'GAME_OF_LIFE_CLEANUP_SECRET_FILE',
  ])
    assert.throws(() => hostedRuntime({ ...env, [key]: '1' }));
  for (const override of [
    { NODE_TLS_REJECT_UNAUTHORIZED: '0' },
    { PG_TLS: 'disable' },
    { GAME_OF_LIFE_EDGE_SECRET: '' },
    { GAME_OF_LIFE_ASSETS: '' },
  ])
    assert.throws(() => hostedRuntime({ ...env, ...override }));
});

test('only edge-replaced canonical HTTPS assertions admit container HTTP traffic', async (): Promise<void> => {
  const runtime = hostedRuntime(env);
  assert.ok(runtime);
  const server = createServer((request, response): void => {
    response
      .writeHead(trustedIngress(request, 'https://life.example.test', runtime) ? 200 : 400)
      .end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  try {
    const rejected: Record<string, string>[] = [
      {},
      { 'x-forwarded-host': 'life.example.test', 'x-forwarded-proto': 'https' },
      {
        'x-forwarded-host': 'evil.test',
        'x-forwarded-proto': 'https',
        'x-life-ingress': runtime.edgeSecret,
      },
      {
        'x-forwarded-host': 'life.example.test',
        'x-forwarded-proto': 'http',
        'x-life-ingress': runtime.edgeSecret,
      },
    ];
    for (const headers of rejected) assert.equal((await fetch(url, { headers })).status, 400);
    const forwarded = forwardRequest(
      new Request('https://life.example.test/api/session', {
        headers: {
          Forwarded: 'host=evil.test',
          'X-Forwarded-Host': 'evil.test',
          'X-Forwarded-Proto': 'http',
          'X-Life-Ingress': 'forged',
        },
      }),
      'https://life.example.test',
      runtime.edgeSecret,
    );
    assert.equal((await fetch(url, { headers: forwarded.headers })).status, 200);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
