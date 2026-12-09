import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { hostedUi } from './hosted-ui.js';

test('packaged UI supports app routes without exposing source maps, dotfiles or missing assets', async (): Promise<void> => {
  const directory = await mkdtemp(join(tmpdir(), 'life-hosted-ui-'));
  const outside = await mkdtemp(join(tmpdir(), 'life-hosted-outside-'));
  await mkdir(join(directory, 'assets'));
  await writeFile(join(outside, 'private.js'), 'outside packaged directory');
  await symlink(
    outside,
    join(directory, 'assets', 'linked'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  await writeFile(join(directory, 'index.html'), '<html>packaged app</html>');
  await writeFile(join(directory, 'assets', 'app.js'), 'export const app = true;');
  await writeFile(join(directory, 'assets', 'app.js.map'), 'private source');
  await writeFile(join(directory, '.env'), 'private settings');
  const serve = await hostedUi(directory);
  await writeFile(join(directory, 'assets', 'not-packaged.js'), 'not part of startup assets');
  const server = createServer((request, response): void => {
    serve(request.url ?? '/', response);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
  try {
    for (const path of ['/', '/play', '/account']) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 200);
      assert.equal(await response.text(), '<html>packaged app</html>');
      assert.match(response.headers.get('content-security-policy') ?? '', /script-src 'self';/);
    }
    const asset = await fetch(origin + '/assets/app.js');
    assert.equal(asset.headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.equal(await asset.text(), 'export const app = true;');
    for (const path of [
      '/assets/missing.js',
      '/assets/not-packaged.js',
      '/assets/app.js.map',
      '/.env',
      '/%2eenv',
      '/a%5c..%5c.env',
      '/assets/linked/private.js',
      '/%2e%2e%2fprivate.js',
    ]) {
      assert.equal((await fetch(origin + path)).status, 404);
    }
    assert.equal((await fetch(origin + '/%invalid')).status, 400);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(directory, { recursive: true });
    await rm(outside, { recursive: true });
  }
});

test('hosted UI readiness fails when the packaged entry point is missing', async (): Promise<void> => {
  const directory = await mkdtemp(join(tmpdir(), 'life-hosted-missing-'));
  try {
    await assert.rejects(hostedUi(directory), /Packaged UI entry point missing/);
  } finally {
    await rm(directory, { recursive: true });
  }
});
