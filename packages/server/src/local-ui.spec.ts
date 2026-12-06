import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { localUiOrigin, proxyLocalUi } from './local-ui.js';

test('local UI proxy cannot be enabled outside the isolated harness or target an arbitrary origin', () => {
  const previous = { local: process.env.LOCAL_IDENTITY_TEST, ui: process.env.LOCAL_UI_ORIGIN };
  try {
    process.env.LOCAL_UI_ORIGIN = 'http://host.docker.internal:32100';
    delete process.env.LOCAL_IDENTITY_TEST;
    assert.throws(localUiOrigin);
    process.env.LOCAL_IDENTITY_TEST = '1';
    assert.equal(localUiOrigin(), process.env.LOCAL_UI_ORIGIN);
    for (const url of [
      'http://evil.example:32100',
      'http://127.0.0.1:32100/path',
      'http://user:password@127.0.0.1:32100',
      'https://127.0.0.1:32100',
    ]) {
      process.env.LOCAL_UI_ORIGIN = url;
      assert.throws(localUiOrigin);
    }
  } finally {
    if (previous.local === undefined) delete process.env.LOCAL_IDENTITY_TEST;
    else process.env.LOCAL_IDENTITY_TEST = previous.local;
    if (previous.ui === undefined) delete process.env.LOCAL_UI_ORIGIN;
    else process.env.LOCAL_UI_ORIGIN = previous.ui;
  }
});

test('dev proxy pins upstream origin and never passes browser cookies or authorization', async () => {
  const upstream = createServer((request, response) => {
    assert.equal(request.headers.cookie, undefined);
    assert.equal(request.headers.authorization, undefined);
    assert.equal(request.url, '//another-host/src.ts?x=1');
    response.setHeader('Content-Type', 'text/javascript');
    response.end('export const test = true;');
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const address = upstream.address();
  assert.ok(address && typeof address !== 'string');
  const proxy = createServer((request, response) => {
    void proxyLocalUi(`http://127.0.0.1:${address.port}`, request.url ?? '/', response);
  });
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  const proxyAddress = proxy.address();
  assert.ok(proxyAddress && typeof proxyAddress !== 'string');
  try {
    const response = await fetch(`http://127.0.0.1:${proxyAddress.port}//another-host/src.ts?x=1`, {
      headers: { Cookie: 'life_session=secret', Authorization: 'Bearer secret' },
    });
    assert.equal(await response.text(), 'export const test = true;');
    assert.equal(response.headers.get('content-type'), 'text/javascript');
  } finally {
    proxy.closeAllConnections();
    upstream.closeAllConnections();
    await Promise.all([
      new Promise<void>((resolve) => proxy.close(() => resolve())),
      new Promise<void>((resolve) => upstream.close(() => resolve())),
    ]);
  }
});
