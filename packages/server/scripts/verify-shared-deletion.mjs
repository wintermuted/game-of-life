import assert from 'node:assert/strict';
import { createServer, request as upstreamRequest } from 'node:http';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import {
  authorityDiagnostics,
  authorityWindow,
  installAuthorityPacing,
} from './authority-window.mjs';
import { identityHarness } from './identity-harness.mjs';

export async function verifySharedDeletion({
  browser,
  apps,
  inbox,
  compose,
  poll,
  evidence,
  pass,
}) {
  const state = process.env.LIFE_STATE;
  const { composeAsync, verifyHostRoute } = await identityHarness();
  const enrollmentFile = join(state, 'bff', 'deletion', 'apps.json');
  const enrollment = JSON.parse(await readFile(enrollmentFile, 'utf8'));
  const originalEnrollment = JSON.stringify(enrollment);
  const secret = (await readFile(join(state, 'bff', 'b', 'cleanup'), 'utf8')).trim();
  const contexts = await Promise.all([0, 1, 2].map(() => browser.newContext()));
  for (const context of contexts) await installAuthorityPacing(context);
  const [ownerContext, deviceContext, survivorContext] = contexts;
  const owner = await ownerContext.newPage();
  const device = await deviceContext.newPage();
  const survivor = await survivorContext.newPage();
  const errors = [];
  for (const page of [owner, device, survivor])
    page.on('pageerror', (error) => errors.push(error.message));
  for (const context of contexts)
    context.on('page', (page) => page.on('pageerror', (error) => errors.push(error.message)));
  function query(service, source, sql, parameters = []) {
    const script = `import {pool} from ${JSON.stringify(source)};const p=${service === 'identity' ? 'pool' : 'pool()'};try{console.log(JSON.stringify((await p.query(${JSON.stringify(sql)},${JSON.stringify(parameters)})).rows));}finally{await p.end()}`;
    return JSON.parse(
      compose(
        'exec',
        '-T',
        service,
        'node',
        '--import',
        'tsx',
        '--input-type=module',
        '-e',
        script,
      ),
    );
  }
  const db = (app, sql, parameters) => query(`app-${app}`, './src/config.ts', sql, parameters);
  const providerDb = (sql, parameters) =>
    query('identity', './apps/identity/src/auth.ts', sql, parameters);
  const runner = (...args) =>
    composeAsync(
      'exec',
      '-T',
      'identity',
      'node',
      '--import',
      'tsx',
      'apps/identity/src/run-deletions.ts',
      ...args,
    );
  async function api(page, path, method = 'GET', payload) {
    return page.evaluate(
      async ({ path, method, payload }) => {
        const session = await (await fetch('/api/session')).json();
        const result = await fetch(path, {
          method,
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf },
          ...(payload ? { body: JSON.stringify(payload) } : {}),
        });
        return { status: result.status, body: await result.json() };
      },
      { path, method, payload },
    );
  }
  async function accept(page, app) {
    await page.waitForURL(
      (url) => url.pathname === '/consent' || (url.origin === apps[app] && url.pathname === '/'),
    );
    if (new URL(page.url()).pathname === '/consent')
      await page.getByRole('button', { name: 'Allow sign-in', exact: true }).click();
    await page.waitForURL(apps[app] + '/');
  }
  async function signIn(page, app, credentials) {
    await page.goto(apps[app] + '/account');
    await page.getByRole('button', { name: 'Sign in with Player Character', exact: true }).click();
    await page.waitForURL(
      (url) =>
        ['/sign-in', '/consent'].includes(url.pathname) ||
        (url.origin === apps[app] && url.pathname === '/'),
    );
    if (new URL(page.url()).pathname === '/sign-in') {
      assert.ok(credentials, 'Existing provider browser session should SSO.');
      await new Promise((resolve) => setTimeout(resolve, 11000));
      await page.getByLabel('Username', { exact: true }).fill(credentials.username);
      await page.getByLabel('Password', { exact: true }).fill(credentials.password);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    }
    await accept(page, app);
    const result = await api(page, '/api/session');
    assert.equal(result.status, 200);
    return result.body;
  }
  async function signup(page, suffix) {
    const username = `cleanup${Date.now()}${suffix}`;
    const email = `${username}@player-character.test`;
    const password = randomBytes(24).toString('base64url');
    await poll(async () => {
      await page.goto(apps.a + '/account');
      await page
        .getByRole('button', { name: 'Sign in with Player Character', exact: true })
        .waitFor({ timeout: 3000 });
    });
    await page.getByRole('button', { name: 'Sign in with Player Character', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/sign-in');
    await page.getByRole('link', { name: 'Create an account', exact: true }).click();
    await page.getByLabel('Display name').fill('Disposable deletion verification');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Username', { exact: true }).fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/verification-sent');
    const verification = await poll(async () => {
      const list = await (await fetch(`${inbox}/api/v1/messages`)).json();
      const entry = list.messages.find((message) =>
        message.To.some((recipient) => recipient.Address === email),
      );
      assert.ok(entry);
      const message = await (await fetch(`${inbox}/api/v1/message/${entry.ID}`)).json();
      const link = message.Text.match(/http:\/\/localhost:\d+\/api\/auth\/verify-email[^\s]+/)?.[0];
      assert.ok(link);
      return link;
    });
    const verified = await page.context().newPage();
    await verified.goto(verification);
    await verified.waitForURL((url) => url.searchParams.get('verified') === 'true');
    await verified.close();
    await page.getByRole('link', { name: 'Continue to sign in', exact: true }).click();
    await page.getByLabel('Username', { exact: true }).fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await accept(page, 'a');
    return { username, password };
  }
  let deliveries = 0;
  let proxyError;
  let subject;
  let revokedBeforeDelivery = false;
  // Test-only fault injection lives outside either product and never logs credentials.
  const proxy = createServer(async (request, response) => {
    try {
      if (request.method === 'GET' && request.url === '/verification-health') {
        response.writeHead(204).end();
        return;
      }
      assert.equal(request.url, '/api/account-cleanup');
      assert.equal(request.headers.authorization, `Bearer ${secret}`);
      assert.equal(revokedBeforeDelivery, true);
      const phase = deliveries++;
      if (phase === 1) {
        response.writeHead(503);
        response.end();
        return;
      }
      const target = new URL(apps.b);
      const upstream = upstreamRequest(
        {
          hostname: '127.0.0.1',
          port: target.port,
          path: '/api/account-cleanup',
          method: 'POST',
          headers: {
            host: target.host,
            'content-type': 'application/json',
            authorization:
              phase === 0 ? 'Bearer invalid-operator-credential' : request.headers.authorization,
          },
        },
        (result) => {
          if (phase === 2) {
            if (result.statusCode !== 200)
              proxyError = new Error('Lost-ack fixture must follow a committed 200 purge.');
            result.resume();
            result.on('end', () => response.destroy());
          } else {
            response.writeHead(result.statusCode, { 'Content-Type': 'application/json' });
            result.pipe(response);
          }
        },
      );
      upstream.on('error', (error) => {
        proxyError = error;
        response.destroy();
      });
      request.pipe(upstream);
    } catch (error) {
      proxyError = error;
      response.destroy();
    }
  });
  proxy.listen(0, '0.0.0.0');
  await once(proxy, 'listening');
  const proxyAddress = proxy.address();
  assert.ok(proxyAddress && typeof proxyAddress !== 'string');
  enrollment.find((entry) => entry.appId === 'life-b').cleanupUrl =
    `http://host.docker.internal:${proxyAddress.port}/api/account-cleanup`;
  async function replaceEnrollment(text) {
    const temporary = enrollmentFile + '.next';
    await writeFile(temporary, text);
    await rename(temporary, enrollmentFile);
  }
  async function status(page, heading) {
    await page.getByRole('button', { name: 'Check deletion status', exact: true }).click();
    await page.getByRole('heading', { name: heading, exact: true }).waitFor();
  }
  async function due(operationId) {
    const [{ milliseconds }] = providerDb(
      'SELECT GREATEST(0,extract(epoch FROM ("nextAttemptAt"-clock_timestamp()))*1000)::float8 AS milliseconds FROM account_deletion WHERE id=$1',
      [operationId],
    );
    assert.ok(milliseconds <= 121000, 'Native backoff must remain bounded in this scenario.');
    await new Promise((resolve) => setTimeout(resolve, Math.ceil(milliseconds) + 1000));
  }
  try {
    await verifyHostRoute(`http://host.docker.internal:${proxyAddress.port}/verification-health`);
    await replaceEnrollment(JSON.stringify(enrollment));
    const credentials = await signup(owner, 'a');
    const otherCredentials = await signup(survivor, 'b');
    const sessions = { a: (await api(owner, '/api/session')).body };
    assert.equal(sessions.a.deletionAvailable, true);
    sessions.b = await signIn(owner, 'b');
    await signIn(device, 'a', credentials);
    await signIn(device, 'b');
    const survivorSession = (await api(survivor, '/api/session')).body;
    subject = db('a', 'SELECT subject FROM app_users WHERE id=$1', [sessions.a.userId])[0].subject;
    const rules = Object.fromEntries(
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
    );
    const snapshot = {
      title: 'Private cleanup fixture',
      grid: { '0,0': '#abcdef', '1,0': '#123456' },
      rules,
      rulesLocked: false,
    };
    for (const app of ['a', 'b']) {
      await owner.goto(apps[app] + '/account');
      assert.equal((await api(owner, '/api/boards', 'POST', { snapshot })).status, 201);
      const imported = await api(owner, '/api/boards/import', 'POST', {
        snapshot,
        importKey: 'd'.repeat(64),
      });
      assert.equal(imported.status, 200);
      assert.equal(
        (await api(owner, `/api/boards/${imported.body.id}`, 'DELETE', { revision: 1 })).status,
        200,
      );
      assert.equal(
        db(app, 'SELECT count(*)::int AS count FROM boards WHERE user_id=$1', [
          sessions[app].userId,
        ])[0].count,
        2,
      );
    }
    const survivorBoard = await api(survivor, '/api/boards', 'POST', {
      snapshot: { ...snapshot, title: 'Other account remains' },
    });
    assert.equal(survivorBoard.status, 201);
    const editor = await ownerContext.newPage();
    await editor.goto(
      apps.a +
        '/play?mode=edit&pattern=' +
        encodeURIComponent(Buffer.from(JSON.stringify(snapshot.grid)).toString('base64')),
    );
    await editor.locator('.code-block code.language-json').waitFor();
    await editor.evaluate(() => {
      localStorage.setItem('cleanup-browser-original', 'keep-original');
      sessionStorage.setItem('cleanup-unsaved-draft', 'keep-draft');
    });
    const original = await editor.evaluate(() => ({
      grid: JSON.parse(document.querySelector('.code-block code.language-json').textContent),
      local: Object.fromEntries(Object.entries(localStorage)),
      session: Object.fromEntries(Object.entries(sessionStorage)),
    }));
    assert.deepStrictEqual(original.grid, snapshot.grid);
    await editor.screenshot({ path: join(evidence, 'deletion-editor-before.png') });
    await authorityWindow(browser);
    await owner.goto(apps.a + '/account');
    const review = owner.getByRole('link', {
      name: 'Review shared-account deletion (opens a new tab)',
      exact: true,
    });
    await review.waitFor();
    const [confirmation] = await Promise.all([ownerContext.waitForEvent('page'), review.click()]);
    await confirmation.getByLabel('Current password', { exact: true }).waitFor();
    await confirmation.getByText('Game of Life A', { exact: true }).waitFor();
    await confirmation.getByText('Game of Life B', { exact: true }).waitFor();
    await confirmation
      .getByLabel('Current password', { exact: true })
      .fill('incorrect-current-password');
    await confirmation
      .getByLabel('Type DELETE MY SHARED ACCOUNT', { exact: true })
      .fill('DELETE MY SHARED ACCOUNT');
    await confirmation
      .getByLabel(
        'I understand this deletes my shared account and data in every app listed above.',
        { exact: true },
      )
      .check();
    await confirmation
      .getByRole('button', { name: 'Confirm shared-account deletion', exact: true })
      .click();
    await confirmation
      .getByText('The current password was not accepted.', { exact: true })
      .waitFor();
    assert.equal(
      providerDb('SELECT count(*)::int AS count FROM account_deletion WHERE subject=$1', [
        subject,
      ])[0].count,
      0,
    );
    await confirmation.getByLabel('Current password', { exact: true }).fill(credentials.password);
    await confirmation
      .getByRole('button', { name: 'Confirm shared-account deletion', exact: true })
      .click();
    await confirmation.waitForURL((url) => url.pathname === '/account/deletion-status');
    await confirmation.getByRole('heading', { name: 'Deletion pending', exact: true }).waitFor();
    const [{ id: operationId }] = providerDb('SELECT id FROM account_deletion WHERE subject=$1', [
      subject,
    ]);
    const revoked = providerDb(
      ['session', 'oauthAccessToken', 'oauthRefreshToken', 'oauthConsent']
        .map((table) => `SELECT count(*)::int AS count FROM "${table}" WHERE "userId"=$1`)
        .join(' UNION ALL '),
      [subject],
    );
    assert.ok(revoked.every((row) => row.count === 0));
    revokedBeforeDelivery = true;
    for (const app of ['a', 'b']) {
      await device.goto(apps[app] + '/account');
      assert.equal((await api(device, '/api/session')).status, 401);
    }
    pass(
      'Real provider password reauthentication rejected a wrong password, confirmed both app impacts and revoked every device before cleanup delivery; status stayed pending.',
    );
    await runner('run');
    assert.equal(proxyError, undefined);
    await status(confirmation, 'Deletion needs operator attention');
    assert.equal(
      db('a', 'SELECT count(*)::int AS count FROM app_users WHERE id=$1', [sessions.a.userId])[0]
        .count,
      0,
    );
    assert.equal(
      db('b', 'SELECT count(*)::int AS count FROM boards WHERE user_id=$1', [sessions.b.userId])[0]
        .count,
      2,
    );
    await confirmation.screenshot({
      path: join(evidence, 'deletion-needs-attention.png'),
      mask: [confirmation.getByLabel('Private deletion status code', { exact: true })],
    });
    await runner('retry', operationId);
    await runner('run');
    await status(confirmation, 'Deletion pending');
    assert.equal(
      db('b', 'SELECT count(*)::int AS count FROM boards WHERE user_id=$1', [sessions.b.userId])[0]
        .count,
      2,
    );
    await due(operationId);
    await runner('run');
    assert.equal(proxyError, undefined);
    await status(confirmation, 'Deletion pending');
    assert.equal(
      db('b', 'SELECT count(*)::int AS count FROM boards WHERE user_id=$1', [sessions.b.userId])[0]
        .count,
      0,
    );
    assert.equal(
      db('b', 'SELECT count(*)::int AS count FROM account_cleanup WHERE operation_id=$1', [
        operationId,
      ])[0].count,
      1,
    );
    compose('restart', 'identity');
    await poll(async () =>
      assert.equal((await fetch(new URL('/health', confirmation.url()))).status, 200),
    );
    compose('restart', 'app-b');
    await poll(async () =>
      assert.equal((await fetch(`http://127.0.0.1:${new URL(apps.b).port}/health`)).status, 200),
    );
    await due(operationId);
    await runner('run');
    await status(confirmation, 'Shared-account deletion completed');
    await confirmation.reload();
    await confirmation
      .getByRole('heading', { name: 'Shared-account deletion completed', exact: true })
      .waitFor();
    assert.equal(deliveries, 4);
    assert.equal(proxyError, undefined);
    for (const app of ['a', 'b']) {
      for (const table of ['boards', 'app_sessions']) {
        assert.equal(
          db(app, `SELECT count(*)::int AS count FROM ${table} WHERE user_id=$1`, [
            sessions[app].userId,
          ])[0].count,
          0,
        );
      }
      assert.equal(
        db(app, 'SELECT count(*)::int AS count FROM app_users WHERE id=$1', [
          sessions[app].userId,
        ])[0].count,
        0,
      );
    }
    assert.equal(
      providerDb('SELECT count(*)::int AS count FROM "user" WHERE id=$1', [subject])[0].count,
      0,
    );
    pass(
      'Actual401 became persisted needs-attention, actual503 remained pending, lost committed acknowledgment remained pending across restart, and idempotent retry alone enabled completed status.',
    );
    await editor.evaluate(() => window.dispatchEvent(new Event('focus')));
    await editor
      .getByRole('region', { name: 'Account boards (local development)' })
      .getByRole('status')
      .filter({ hasText: 'No active Game of Life session' })
      .waitFor();
    const preserved = await editor.evaluate(() => ({
      grid: JSON.parse(document.querySelector('.code-block code.language-json').textContent),
      local: Object.fromEntries(Object.entries(localStorage)),
      session: Object.fromEntries(Object.entries(sessionStorage)),
    }));
    assert.deepStrictEqual(preserved, original);
    assert.equal((await api(survivor, `/api/boards/${survivorBoard.body.id}`)).status, 200);
    assert.equal((await api(survivor, '/api/session')).body.userId, survivorSession.userId);
    await editor.screenshot({ path: join(evidence, 'deletion-editor-after.png') });
    await confirmation.screenshot({
      path: join(evidence, 'deletion-completed.png'),
      mask: [confirmation.getByLabel('Private deletion status code', { exact: true })],
    });
    assert.deepStrictEqual(errors, []);
    assert.ok(otherCredentials.username !== credentials.username);
    pass(
      'Both databases purged live boards/import receipts/deleted tombstones/mappings/sessions; other account, browser originals and the open unsaved editor cell coordinates/colors remained unchanged.',
    );
  } catch (error) {
    const pages = contexts.flatMap((context) => context.pages()).filter((page) => !page.isClosed());
    await writeFile(
      join(evidence, 'deletion-browser-failure.json'),
      JSON.stringify(
        {
          errors,
          pages: pages.map((page) => {
            const url = new URL(page.url());
            return { origin: url.origin, path: url.pathname };
          }),
        },
        null,
        2,
      ),
    );
    for (const [index, page] of pages.entries())
      await page.screenshot({
        path: join(evidence, `deletion-failure-${index}.png`),
        mask: [page.locator('input, textarea')],
      });
    throw error;
  } finally {
    await writeFile(
      join(evidence, 'deletion-authority-requests.json'),
      JSON.stringify(authorityDiagnostics(browser), null, 2),
    );
    await replaceEnrollment(originalEnrollment);
    proxy.closeAllConnections();
    await new Promise((resolve) => proxy.close(resolve));
    await Promise.all(contexts.map((context) => context.close()));
  }
}
