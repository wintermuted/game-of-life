import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import * as oidc from 'openid-client';
import { configuration, logoutClaims, preferredUsername } from './protocol.js';
import type { Settings } from './config.js';

const config: Settings = {
  app: 'a',
  origin: 'https://a.example.com',
  issuer: 'https://identity.example.com/api/auth',
  clientId: 'client-a',
  clientSecret: 'fixture-only',
  storageSecret: 'x'.repeat(48),
};
test('OIDC custom fetch adapts typed byte bodies without losing headers or transport guards', async (): Promise<void> => {
  const requests: RequestInit[] = [];
  const fetcher: typeof fetch = async (_input, options): Promise<Response> => {
    if (options) requests.push(options);
    return Response.json({
      issuer: config.issuer,
      token_endpoint: `${config.issuer}/token`,
      jwks_uri: `${config.issuer}/jwks`,
    });
  };
  const client = await configuration(config, fetcher);
  const adapter = client[oidc.customFetch];
  assert.ok(adapter);
  const buffer = new SharedArrayBuffer(5);
  const bytes = new Uint8Array(buffer, 1, 3);
  bytes.set([1, 2, 3]);
  const signal = new AbortController().signal;
  await adapter(`${config.issuer}/token`, {
    body: bytes,
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    redirect: 'manual',
    signal,
  });
  const sent = requests.at(-1);
  assert.ok(sent?.body instanceof ArrayBuffer);
  assert.deepStrictEqual([...new Uint8Array(sent.body)], [1, 2, 3]);
  assert.equal(sent.method, 'POST');
  assert.equal(sent.redirect, 'manual');
  assert.equal(sent.signal, signal);
  assert.deepStrictEqual(sent.headers, { 'content-type': 'application/octet-stream' });
});
test('signed logout requires exact issuer/audience/event/sid/time/no nonce and signature', async (): Promise<void> => {
  const keys = await generateKeyPair('EdDSA');
  const publicKey = await exportJWK(keys.publicKey);
  const fetcher: typeof fetch = async (): Promise<Response> =>
    Response.json({ keys: [{ ...publicKey, kid: 'fixture', alg: 'EdDSA' }] });
  const now = Math.floor(Date.now() / 1000);
  const base = {
    iss: config.issuer,
    aud: config.clientId,
    iat: now,
    exp: now + 120,
    jti: 'fixture-replay',
    sid: 'device-one',
    events: { 'http://schemas.openid.net/event/backchannel-logout': {} },
  };
  async function signed(
    overrides: Record<string, unknown> = {},
    typ = 'logout+jwt',
  ): Promise<string> {
    return new SignJWT({ ...base, ...overrides })
      .setProtectedHeader({ alg: 'EdDSA', kid: 'fixture', typ })
      .sign(keys.privateKey);
  }
  assert.deepStrictEqual(await logoutClaims(await signed(), config, fetcher), {
    sid: 'device-one',
    jti: 'fixture-replay',
    expires: (now + 120) * 1000 + 5000,
  });
  for (const changes of [
    { iss: 'https://wrong.example.com' },
    { aud: 'another-client' },
    { events: {} },
    { events: { 'http://schemas.openid.net/event/backchannel-logout': { extra: true } } },
    { sid: '' },
    { nonce: 'forbidden' },
    { exp: now - 20 },
    { iat: now + 30 },
    { exp: now + 121 },
    { jti: '' },
  ]) {
    await assert.rejects(logoutClaims(await signed(changes), config, fetcher));
  }
  await assert.rejects(logoutClaims(await signed({}, 'JWT'), config, fetcher));
  const token = await signed();
  const parts = token.split('.');
  parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
  await assert.rejects(logoutClaims(parts.join('.'), config, fetcher));
});

test('maintained OIDC grant validation rejects signed fixture ID-token issuer/audience/nonce/signature/expiry', async (): Promise<void> => {
  const keys = await generateKeyPair('EdDSA');
  const publicKey = await exportJWK(keys.publicKey);
  const metadata = {
    issuer: config.issuer,
    token_endpoint: `${config.issuer}/token`,
    jwks_uri: `${config.issuer}/jwks`,
    id_token_signing_alg_values_supported: ['EdDSA'],
  };
  const now = Math.floor(Date.now() / 1000);
  const base = {
    iss: config.issuer,
    aud: config.clientId,
    sub: 'fixture-subject',
    sid: 'fixture-sid',
    nonce: 'expected-nonce',
    iat: now,
    exp: now + 300,
  };
  async function grant(
    changes: Record<string, unknown> = {},
    corrupt = false,
  ): Promise<oidc.IDToken> {
    let token = await new SignJWT({ ...base, ...changes })
      .setProtectedHeader({ alg: 'EdDSA', kid: 'fixture' })
      .sign(keys.privateKey);
    if (corrupt) {
      const parts = token.split('.');
      parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
      token = parts.join('.');
    }
    const client = new oidc.Configuration(
      metadata,
      config.clientId,
      { id_token_signed_response_alg: 'EdDSA' },
      oidc.ClientSecretPost(config.clientSecret),
    );
    client[oidc.customFetch] = async (input): Promise<Response> =>
      String(input).endsWith('/jwks')
        ? Response.json({ keys: [{ ...publicKey, kid: 'fixture', alg: 'EdDSA' }] })
        : Response.json({
            access_token: 'opaque-fixture',
            token_type: 'Bearer',
            expires_in: 300,
            id_token: token,
          });
    oidc.enableNonRepudiationChecks(client);
    const tokens = await oidc.authorizationCodeGrant(
      client,
      new URL('https://a.example.com/callback?code=fixture&state=expected-state'),
      {
        expectedState: 'expected-state',
        expectedNonce: 'expected-nonce',
        pkceCodeVerifier: 'fixture-verifier',
        idTokenExpected: true,
      },
    );
    const claims = tokens.claims();
    assert.ok(claims);
    return claims;
  }
  const named = await grant({ preferred_username: 'fixture-player' });
  assert.equal(preferredUsername(named), 'fixture-player');
  assert.equal(named.sub, base.sub);
  for (const claim of [{}, { preferred_username: '   ' }, { preferred_username: 42 }])
    assert.equal(preferredUsername(await grant(claim)), undefined);
  for (const changes of [
    { iss: 'https://wrong.example.com' },
    { aud: 'other-client' },
    { nonce: 'wrong-nonce' },
    { exp: now - 120 },
  ])
    await assert.rejects(grant(changes));
  await assert.rejects(grant({ preferred_username: 'unverified' }, true));
});
