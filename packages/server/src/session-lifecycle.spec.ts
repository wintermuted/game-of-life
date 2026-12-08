import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as oidc from 'openid-client';
import { sessionActivity, authorizeSession } from './session-lifecycle.js';
import { AuthorityUnavailable } from './protocol.js';
import type { Settings } from './config.js';
import type { Session } from './store.js';

const settings: Settings = {
  app: 'a',
  origin: 'https://a.example.com',
  issuer: 'https://identity.example.com/api/auth',
  clientId: 'client-a',
  clientSecret: 'fixture',
  storageSecret: 'x'.repeat(48),
};
function session(): Session {
  return {
    id: 'local',
    userId: 'user',
    issuer: settings.issuer,
    subject: 'subject',
    sid: 'sid',
    csrf: 'csrf',
    accessToken: 'original',
    expires: Date.now() + 60000,
  };
}
function client(
  claims: Record<string, unknown>,
  tokens: string[],
  activityEndpoint: string | null = `${settings.issuer}/oauth2/session-activity`,
): oidc.Configuration {
  const config = new oidc.Configuration(
    {
      issuer: settings.issuer,
      introspection_endpoint: `${settings.issuer}/oauth2/introspect`,
      player_character_session_activity_endpoint: activityEndpoint,
    },
    settings.clientId,
    undefined,
    oidc.ClientSecretPost(settings.clientSecret),
  );
  config[oidc.customFetch] = async (_url, init): Promise<Response> => {
    tokens.push(new URLSearchParams(String(init?.body)).get('token') ?? '');
    return Response.json(claims);
  };
  return config;
}
function claims(): Record<string, unknown> {
  return {
    active: true,
    client_id: settings.clientId,
    sub: 'subject',
    sid: 'sid',
    iss: settings.issuer,
    scope: 'openid',
    exp: Math.floor(Date.now() / 1000) + 600,
  };
}
test('discovered activity endpoint sends only confidential-client binding and intent, exposing no tokens', async () => {
  const now = Math.floor(Date.now() / 1000);
  for (const intent of ['read', 'activity', 'continue'] as const) {
    const fetcher: typeof fetch = async (url, init): Promise<Response> => {
      assert.equal(url, `${settings.issuer}/oauth2/session-activity`);
      assert.ok(init);
      assert.equal(init?.method, 'POST');
      assert.deepStrictEqual(init.headers, { 'Content-Type': 'application/x-www-form-urlencoded' });
      assert.deepStrictEqual(Object.fromEntries(new URLSearchParams(String(init.body))), {
        grant_type: 'urn:wintermuted:params:oauth:grant-type:session-activity',
        client_id: 'client-a',
        client_secret: 'fixture',
        subject_token: 'original',
        intent,
      });
      return Response.json({
        expires_at: now + 60,
        server_now: now,
        warning: true,
        token_expires_at: now + 50,
      });
    };
    assert.deepStrictEqual(
      await sessionActivity(client(claims(), []), settings, fetcher, session(), intent),
      {
        expiresAt: (now + 60) * 1000,
        serverNow: now * 1000,
        warning: true,
      },
    );
  }
});
test('only authoritative invalid_grant ends a session; malformed state, auth failures and outages fail unavailable', async () => {
  const now = Math.floor(Date.now() / 1000);
  const valid = {
    expires_at: now + 900,
    server_now: now,
    warning: false,
    token_expires_at: now + 600,
  };
  const inactive: typeof fetch = async () =>
    Response.json({ error: 'invalid_grant' }, { status: 400 });
  assert.equal(
    await sessionActivity(client(claims(), []), settings, inactive, session(), 'read'),
    undefined,
  );
  for (const [status, data] of [
    [503, {}],
    [401, { error: 'invalid_client' }],
    [400, { error: 'unauthorized_client' }],
    [400, { error: 'unsupported_grant_type' }],
    [429, { error: 'invalid_grant' }],
    [200, {}],
    [200, { ...valid, warning: true }],
    [200, { ...valid, expires_at: now }],
    [200, { ...valid, token_expires_at: now }],
    [200, { ...valid, expires_at: now + 902 }],
  ] as const) {
    const fetcher: typeof fetch = async () => Response.json(data, { status });
    await assert.rejects(
      sessionActivity(client(claims(), []), settings, fetcher, session(), 'read'),
      AuthorityUnavailable,
    );
  }
});
test('missing or untrusted activity discovery fails closed before sending credentials', async () => {
  for (const endpoint of [
    null,
    'https://attacker.example.com/api/auth/oauth2/session-activity',
    `${settings.issuer}/oauth2/token`,
    `${settings.issuer}/oauth2/session-activity?redirect=elsewhere`,
  ]) {
    let called = false;
    const fetcher: typeof fetch = async () => {
      called = true;
      throw new Error('Must not fetch.');
    };
    await assert.rejects(
      sessionActivity(client(claims(), [], endpoint), settings, fetcher, session(), 'read'),
      AuthorityUnavailable,
    );
    assert.equal(called, false);
  }
});
test('near-expiry rotation introspects replacement binding before updating durable session fields', async () => {
  const local = session();
  const tokens: string[] = [];
  const config = client(claims(), tokens);
  const expires = Math.floor(Date.now() / 1000) + 600;
  const fetcher: typeof fetch = async (_url, init): Promise<Response> => {
    assert.equal(new URLSearchParams(String(init?.body)).get('subject_token'), 'original');
    return Response.json({
      access_token: 'replacement',
      token_type: 'Bearer',
      scope: 'openid',
      expires_in: 600,
      expires_at: expires,
    });
  };
  assert.equal(await authorizeSession(config, settings, fetcher, local), true);
  assert.deepStrictEqual(tokens, ['original', 'replacement']);
  assert.equal(local.accessToken, 'replacement');
  assert.equal(local.expires, expires * 1000);
});
test('replacement mismatch never authorizes or replaces the old token; reads do not request activity', async () => {
  const local = session();
  let count = 0;
  const config = client(claims(), []);
  config[oidc.customFetch] = async (): Promise<Response> =>
    Response.json(++count === 1 ? claims() : { ...claims(), sid: 'another-session' });
  const fetcher: typeof fetch = async (_url, init): Promise<Response> => {
    const fields = new URLSearchParams(String(init?.body));
    assert.equal(
      fields.get('grant_type'),
      'urn:wintermuted:params:oauth:grant-type:session-renewal',
    );
    assert.equal(fields.has('intent'), false);
    return Response.json({
      access_token: 'replacement',
      token_type: 'Bearer',
      scope: 'openid',
      expires_in: 600,
      expires_at: Math.floor(Date.now() / 1000) + 600,
    });
  };
  await assert.rejects(authorizeSession(config, settings, fetcher, local), AuthorityUnavailable);
  assert.equal(local.accessToken, 'original');
});
