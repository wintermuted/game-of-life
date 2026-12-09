import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { verifyBoards } from './verify-boards.mjs';
import { verifyLifecycle } from './verify-lifecycle.mjs';
import { verifySharedDeletion } from './verify-shared-deletion.mjs';
import {
  authorityDiagnostics,
  authorityWindow,
  installAuthorityPacing,
  activateDevice,
} from './authority-window.mjs';

export async function verifyUi({
  browser,
  page,
  second,
  apps,
  inbox,
  compose,
  poll,
  evidence,
  username,
  password,
  pass,
}) {
  const previous = {
    identity: process.env.VITE_LOCAL_IDENTITY,
    base: process.env.VITE_BASE_URL,
    proxy: process.env.LOCAL_UI_ORIGIN,
  };
  let vite;
  const root = resolve('packages/app');
  const configFile = join(root, 'vite.config.mts');
  const before = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  for (const context of browser.contexts()) await installAuthorityPacing(context);
  try {
    process.env.VITE_BASE_URL = '/';
    delete process.env.VITE_LOCAL_IDENTITY;
    // Historical screenshots are for local PR evidence; CI exercises the current static app.
    const originalApp =
      process.env.LIFE_CI === '1'
        ? undefined
        : execFileSync(
            'git',
            ['show', '95b9fb6c660511d2b171144676d4403947c852fc:packages/app/src/app/App.tsx'],
            { encoding: 'utf8' },
          );
    vite = await createServer({
      root,
      configFile,
      plugins: originalApp
        ? [
            {
              name: 'parent-ui-reference',
              enforce: 'pre',
              load(id) {
                if (id.replaceAll('\\', '/').endsWith('/src/app/App.tsx')) return originalApp;
              },
            },
          ]
        : [],
      server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
    });
    await vite.listen();
    const reference = await before.newPage();
    reference.on('pageerror', (error) => console.error('Static UI script error:', error.message));
    reference.on('console', (message) => {
      if (['error', 'warning'].includes(message.type()))
        console.error('Static UI diagnostic:', message.text());
    });
    const route = originalApp ? 'sign-out' : 'account';
    const heading = originalApp ? /^sign out$/i : /^account$/i;
    const referenceRequests = [];
    reference.on('request', (request) => {
      if (/^\/api\/(?:session|boards)/.test(new URL(request.url()).pathname))
        referenceRequests.push(request.url());
    });
    // Chromium can drop the first module fetches when Docker changes the runner network.
    // Retry only static navigation; keep recording API traffic across every attempt.
    await poll(async () => {
      await reference.goto(vite.resolvedUrls.local[0] + route, { timeout: 5000 });
      await reference.getByRole('heading', { name: heading }).waitFor({ timeout: 5000 });
    });
    await reference.screenshot({
      path: join(evidence, originalApp ? 'before-sign-out.png' : 'static-account.png'),
    });
    await poll(async () => {
      await reference.goto(vite.resolvedUrls.local[0] + 'play?mode=edit', { timeout: 5000 });
      await reference.getByRole('main').waitFor({ timeout: 5000 });
    });
    await reference.screenshot({ path: join(evidence, 'boards-before-browser-only.png') });
    assert.deepEqual(referenceRequests, []);
    await vite.close();

    process.env.VITE_LOCAL_IDENTITY = '1';
    vite = await createServer({
      root,
      configFile,
      server: { host: '0.0.0.0', port: 0, open: false, hmr: false },
    });
    await vite.listen();
    const address = vite.httpServer.address();
    assert.ok(address && typeof address !== 'string');
    process.env.LOCAL_UI_ORIGIN = `http://host.docker.internal:${address.port}`;
    compose('up', '-d', '--wait', '--wait-timeout', '90', 'app-a', 'app-b');
    for (const app of ['a', 'b']) await activateDevice(second, apps[app] + '/account');
    await page.bringToFront();
    await poll(async () => {
      await page.goto(apps.a + '/account');
      await page
        .getByRole('button', { name: 'Sign in with Player Character', exact: true })
        .waitFor({ timeout: 3000 });
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: join(evidence, 'after-anonymous.png') });
    const sentinel = join(process.env.BFF_STATE, 'a', 'ui-access-sentinel');
    await writeFile(sentinel, 'Not a real credential: extensionless access regression fixture.');
    for (const file of [sentinel, resolve('packages/server/src/config.ts')]) {
      const status = await page.evaluate(
        async (path) => (await fetch(path)).status,
        '/@fs/' + file.replaceAll('\\', '/'),
      );
      assert.equal(status, 403, 'BFF must not expose server/state files through Vite.');
    }
    for (const file of [
      resolve('packages/core/src/index.ts'),
      resolve('node_modules/react/package.json'),
    ]) {
      const status = await page.evaluate(
        async (path) => (await fetch(path)).status,
        '/@fs/' + file.replaceAll('\\', '/'),
      );
      assert.equal(status, 200, 'Frontend dependencies remain accessible.');
    }
    pass(
      'Unauthenticated BFF/Vite filesystem requests rejected extensionless state fixtures and server source while allowing frontend dependencies.',
    );

    // Exercise the actual local board route before signing in, without introducing board APIs.
    await page.getByRole('link', { name: 'Continue playing' }).click();
    await page.waitForURL(apps.a + '/play/select');
    await page.goto(apps.a + '/play');
    await page.getByRole('main').waitFor();
    assert.equal(await page.evaluate(async () => (await fetch('/api/boards')).status), 401);
    const storage = await page.evaluate(() => ({
      local: Object.fromEntries(Object.entries(localStorage)),
      session: Object.fromEntries(Object.entries(sessionStorage)),
    }));
    await page.goto(apps.a + '/account');
    await page.getByRole('button', { name: 'Sign in with Player Character', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/sign-in');
    await new Promise((resolve) => setTimeout(resolve, 11000));
    await page.getByLabel('Username', { exact: true }).fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/consent' || url.origin === apps.a);
    if (new URL(page.url()).pathname === '/consent')
      await page.getByRole('button', { name: 'Allow sign-in', exact: true }).click();
    await page.waitForURL(apps.a + '/');
    const expectUsername = process.env.LIFE_EXPECT_PREFERRED_USERNAME !== '0';
    const triggerLabel = expectUsername ? username : 'User menu';
    const triggerText = expectUsername ? username : 'Account';
    const trigger = page
      .locator('summary.header-user-menu-trigger')
      .and(page.getByLabel(triggerLabel, { exact: true }));
    await trigger.getByText(triggerText, { exact: true }).waitFor();
    await page.goto(apps.a + '/account');
    await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
    const payload = await page.evaluate(async () => (await fetch('/api/session')).json());
    assert.equal(payload.authenticated, true);
    assert.deepEqual(
      Object.keys(payload).sort(),
      [
        'app',
        'authenticated',
        'csrf',
        'userId',
        ...(expectUsername ? ['username'] : []),
        ...(process.env.LIFE_SHARED_DELETION === '1' ? ['deletionAvailable'] : []),
      ].sort(),
    );
    assert.equal(payload.username, expectUsername ? username : undefined);
    assert.ok((await page.locator('main').innerText()).includes(payload.userId));
    assert.ok(!(await page.locator('main').innerText()).includes('@'));
    assert.deepEqual(
      await page.evaluate(() => ({
        local: Object.fromEntries(Object.entries(localStorage)),
        session: Object.fromEntries(Object.entries(sessionStorage)),
      })),
      storage,
    );
    await page.screenshot({ path: join(evidence, 'after-authenticated.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: join(evidence, 'after-mobile.png') });
    if (process.env.LIFE_SHARED_DELETION === '1') {
      assert.equal(
        await page
          .locator('section.card')
          .evaluate((card) => card.scrollHeight <= card.clientHeight + 1),
        true,
        'Mobile account card must not clip deletion controls.',
      );
      const review = page.getByRole('link', {
        name: 'Review shared-account deletion (opens a new tab)',
        exact: true,
      });
      await review.scrollIntoViewIfNeeded();
      await review.click({ trial: true });
      await page.screenshot({ path: join(evidence, 'account-deletion-mobile.png') });
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    pass(
      `Actual React navigation, anonymous play, BFF sign-in, truthful account ID, ${expectUsername ? 'accessible username' : 'Account fallback'} and unchanged browser storage; desktop/mobile account views.`,
    );

    // Authoritative outage is not presented as anonymous or authenticated.
    compose('stop', 'identity');
    await page.getByRole('button', { name: 'Check session' }).click();
    await page.getByRole('status').filter({ hasText: 'identity service is unavailable' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Sign out', exact: true }).count(), 0);
    await page.screenshot({ path: join(evidence, 'after-unavailable.png') });
    compose('up', '-d', '--wait', '--wait-timeout', '90', 'identity');
    await poll(async () => {
      await page.getByRole('button', { name: 'Check session' }).click();
      await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor({ timeout: 3000 });
    });
    pass(
      'React account feedback distinguished real authority outage and recovered the surviving durable session.',
    );
    await verifyBoards({ browser, page, second, apps, inbox, compose, poll, evidence, pass });
    // Let upstream calls settle, then leave a complete native quiet window before logout.
    await authorityWindow(browser);
    const recovered = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/session/lifecycle',
    );
    await page.goto(apps.a + '/account');
    const recovery = await recovered;
    assert.equal(recovery.status(), 200, 'Late-phase session must recover authoritatively.');
    assert.equal((await recovery.json()).authenticated, true);
    await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
    await page.evaluate(({ local, session }) => {
      localStorage.clear();
      sessionStorage.clear();
      for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value);
      for (const [key, value] of Object.entries(session)) sessionStorage.setItem(key, value);
    }, storage);

    // JSON mutations retain the same exact Origin, CSRF and return-path guards.
    async function request(path, options = {}) {
      const app = new URL(apps.a);
      const cookie = (await page.context().cookies(apps.a))
        .map((entry) => `${entry.name}=${entry.value}`)
        .join('; ');
      return page.context().request.fetch(`http://127.0.0.1:${app.port}${path}`, {
        ...options,
        headers: { Host: app.host, Cookie: cookie, ...options.headers },
      });
    }
    for (const headers of [{ Origin: 'https://attacker.example.com' }, { Origin: apps.a }]) {
      const rejected = await request('/logout', {
        method: 'POST',
        headers: { ...headers, Accept: 'application/json' },
        form: { csrf: 'wrong', return: '/' },
      });
      assert.equal(rejected.status(), 403);
    }
    const rejectedReturn = await request('/logout', {
      method: 'POST',
      headers: { Origin: apps.a, Accept: 'application/json' },
      form: { csrf: payload.csrf, return: '/account' },
    });
    assert.equal(rejectedReturn.status(), 403);
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm logout', exact: true }).waitFor();
    // App session is already ended, but no provider-completion claim is made yet.
    const ended = await request('/api/session');
    assert.equal(ended.status(), 401);
    assert.deepEqual(Object.keys(await ended.json()).sort(), ['app', 'authenticated', 'csrf']);
    await page.getByRole('button', { name: 'Confirm logout', exact: true }).click();
    await page.waitForURL(apps.a + '/');
    await page.goto(apps.a + '/account');
    await page.getByRole('status').filter({ hasText: 'No active Game of Life session' }).waitFor();
    assert.deepEqual(
      await page.evaluate(() => ({
        local: Object.fromEntries(Object.entries(localStorage)),
        session: Object.fromEntries(Object.entries(sessionStorage)),
      })),
      storage,
    );
    await second.goto(apps.b + '/account');
    await second.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
    pass(
      'Real React logout used native provider confirmation, rejected Origin/CSRF/return tampering, retained local records and left the other device signed in.',
    );
    await verifyLifecycle({
      page,
      second,
      apps,
      compose,
      poll,
      evidence,
      username,
      password,
      pass,
    });
    if (process.env.LIFE_SHARED_DELETION === '1')
      await verifySharedDeletion({ browser, apps, inbox, compose, poll, evidence, pass });
  } finally {
    await writeFile(
      join(evidence, 'authority-requests.json'),
      JSON.stringify(authorityDiagnostics(browser), null, 2),
    );
    await before.close();
    if (vite) await vite.close();
    for (const [name, value] of [
      ['VITE_LOCAL_IDENTITY', previous.identity],
      ['VITE_BASE_URL', previous.base],
      ['LOCAL_UI_ORIGIN', previous.proxy],
    ]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}
