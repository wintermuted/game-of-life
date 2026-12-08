import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

export async function authorityWindow(browser, milliseconds = 71000) {
  // The provider allows 100 introspections and 20 token grants per 60 seconds. Each React
  // action admits before/during/after; separate dense phases without policy changes
  // or mutation retries. Leave a full quiet window, not just time since phase start.
  const paused = [];
  try {
    for (const context of browser.contexts()) {
      for (const target of context.pages()) {
        const client = await context.newCDPSession(target);
        await client.send('Debugger.enable');
        const entry = { client, paused: false, pending: undefined };
        client.on('Debugger.paused', () => {
          entry.paused = true;
        });
        client.on('Debugger.resumed', () => {
          entry.paused = false;
        });
        paused.push(entry);
        const stopped = new Promise((resolve) => client.once('Debugger.paused', resolve));
        await client.send('Debugger.pause');
        entry.pending = target.evaluate(() => undefined).then(
          () => ({ error: undefined }),
          (error) => ({ error }),
        );
        await Promise.race([
          stopped,
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Browser pause was not acknowledged.')), 5000),
          ),
        ]);
      }
    }
    // Stop interval checks without changing clocks, navigating or losing editor state.
    // Allow two in-flight five-second upstream calls, then a genuinely quiet minute.
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
    assert.ok(
      paused.every((entry) => entry.paused),
      'Every browser page must stay paused throughout the quota boundary.',
    );
  } finally {
    for (const entry of paused) {
      try {
        if (entry.paused) await entry.client.send('Debugger.resume');
        const outcome = await entry.pending;
        if (outcome?.error) throw outcome.error;
      } finally {
        await entry.client.detach();
      }
    }
  }
}

export async function verifyBoards({
  browser,
  page,
  second,
  apps,
  inbox,
  compose,
  poll,
  evidence,
  pass,
}) {
  await authorityWindow(browser);
  const panel = page.getByRole('region', { name: 'Account boards (local development)' });
  async function api(target, path, method = 'GET', payload) {
    return target.evaluate(
      async ({ path, method, payload }) => {
        const auth = await (await fetch('/api/session')).json();
        const response = await fetch(path, {
          method,
          headers: { 'X-CSRF-Token': auth.csrf, 'Content-Type': 'application/json' },
          ...(payload ? { body: JSON.stringify(payload) } : {}),
        });
        return {
          status: response.status,
          body: await response.json(),
          cache: response.headers.get('cache-control'),
        };
      },
      { path, method, payload },
    );
  }
  async function list() {
    await panel.getByRole('button', { name: 'List account boards', exact: true }).click();
    await panel.getByRole('status').filter({ hasText: 'list refreshed' }).waitFor();
  }
  async function load(title) {
    await panel.getByRole('button', { name: `Load ${title}`, exact: true }).click();
    await panel.getByRole('button', { name: 'Replace editor with account board' }).click();
    await panel.getByRole('status').filter({ hasText: 'loaded into the editor' }).waitFor();
  }
  async function switchAccount(cookies, userId) {
    await page.context().addCookies(cookies);
    const checked = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/session/lifecycle',
    );
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const response = await checked;
    assert.equal(response.status(), 200);
    assert.equal((await response.json()).userId, userId);
    // "Disconnected" can already be visible after an outage. Wait for the real
    // refresh response and React's paint, not that stale message, before acting.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await panel.getByText(/destination is disconnected/).waitFor();
  }
  const grid = { '-1,2': '#abcdef', '0,2': '#123456' };
  // These are browser-only fixtures, not provider/account substitutes.
  await page.evaluate((grid) => {
    localStorage.setItem(
      'gol.storage.savedBoards',
      JSON.stringify([
        {
          boardId: 'local-source',
          hash: btoa(JSON.stringify(grid)),
          title: 'Browser original',
          updatedAt: 1,
          rulesLocked: false,
          visibility: 'private',
        },
      ]),
    );
    localStorage.setItem(
      'gol.storage.savedTemplateNames',
      JSON.stringify({ 'local-source': 'Browser original' }),
    );
    sessionStorage.setItem('board-draft-fixture', JSON.stringify(grid));
  }, grid);
  await page.goto(
    apps.a +
      `/play?mode=edit&board=local-source&pattern=${encodeURIComponent(Buffer.from(JSON.stringify(grid)).toString('base64'))}`,
  );
  await panel.getByRole('button', { name: 'List account boards' }).waitFor();
  const local = await page.evaluate(() => ({
    saved: localStorage.getItem('gol.storage.savedBoards'),
    names: localStorage.getItem('gol.storage.savedTemplateNames'),
    draft: sessionStorage.getItem('board-draft-fixture'),
  }));
  async function preserved() {
    assert.deepEqual(
      await page.evaluate(() => ({
        saved: localStorage.getItem('gol.storage.savedBoards'),
        names: localStorage.getItem('gol.storage.savedTemplateNames'),
        draft: sessionStorage.getItem('board-draft-fixture'),
      })),
      local,
    );
  }
  await list();
  await panel.getByText('No boards saved to this account.').waitFor();
  await panel.getByLabel('Account board name').fill('Retained account board');
  await panel.getByRole('button', { name: 'Save new account board' }).click();
  await panel.getByRole('status').filter({ hasText: 'Account board saved.' }).waitFor();
  await preserved();
  const saved = await api(page, '/api/boards');
  assert.equal(saved.status, 200);
  assert.equal(saved.cache, 'no-store');
  assert.equal(saved.body.length, 1, 'No automatic browser import.');
  const id = saved.body[0].id;
  const first = await api(page, `/api/boards/${id}`);
  assert.deepEqual(first.body.grid, grid);
  assert.equal(first.body.revision, 1);
  assert.equal(first.body.rulesLocked, false);
  assert.deepEqual(Object.keys(first.body).sort(), [
    'grid',
    'id',
    'revision',
    'rules',
    'rulesLocked',
    'title',
    'updatedAt',
  ]);
  await page.screenshot({ path: join(evidence, 'boards-browser-source-and-account-save.png') });

  // Second real device signs into the SAME BFF/account (app B has separate storage).
  await second.goto(apps.a + '/account');
  const signIn = second.getByRole('button', { name: 'Sign in with Player Character', exact: true });
  await signIn.or(second.getByRole('button', { name: 'Sign out', exact: true })).waitFor();
  if (await signIn.isVisible()) {
    await signIn.click();
    await second.waitForURL((url) => url.pathname === '/consent' || url.origin === apps.a);
    if (new URL(second.url()).pathname === '/consent')
      await second.getByRole('button', { name: 'Allow sign-in', exact: true }).click();
    await second.waitForURL(apps.a + '/');
  }
  assert.equal(
    (await api(second, '/api/boards')).body[0].id,
    id,
    'Both real devices must share the same app account.',
  );
  const changed = {
    title: 'Retained account board',
    grid: { ...grid, '1,2': '#fedcba' },
    rules: first.body.rules,
    rulesLocked: true,
  };
  changed.rules.lifeLikeProfile = { birth: [3, 6], survival: [2, 3] };
  const update = await api(second, `/api/boards/${id}`, 'PUT', { snapshot: changed, revision: 1 });
  assert.equal(update.status, 200);
  assert.equal(update.body.revision, 2);
  await panel.getByRole('button', { name: 'Save again (revision 1)' }).click();
  await panel.getByRole('alert').filter({ hasText: 'Another save changed this board' }).waitFor();
  assert.deepEqual((await api(page, `/api/boards/${id}`)).body, update.body);
  await preserved();
  await panel.getByLabel('Account board name').fill('Conflict retained draft');
  await panel.getByRole('button', { name: 'Save new account board' }).click();
  await panel.getByRole('status').filter({ hasText: 'Account board saved.' }).waitFor();
  const draftCopy = (await api(page, '/api/boards')).body.find(
    (entry) => entry.title === 'Conflict retained draft',
  );
  assert.ok(draftCopy);
  assert.deepEqual(
    (await api(page, `/api/boards/${draftCopy.id}`)).body.grid,
    grid,
    'Stale save failure retained the actual edited cells, not just its title/local source.',
  );
  await list();
  await load('Retained account board');
  await panel.getByRole('heading', { name: 'Retained account board', exact: true }).waitFor();
  assert.equal(
    await page.getByText(/James Nyeholt|james@example\.com/).count(),
    0,
    'Account editor must not inherit sample profile attribution.',
  );
  await page.getByRole('button', { name: 'Save again (revision 2)' }).click();
  await panel.getByRole('status').filter({ hasText: 'Account board saved.' }).waitFor();
  const loadedSave = await api(page, `/api/boards/${id}`);
  assert.deepEqual(loadedSave.body.grid, changed.grid, 'Real editor load restored cell colors.');
  assert.deepEqual(
    loadedSave.body.rules.lifeLikeProfile,
    changed.rules.lifeLikeProfile,
    'Real editor load restored custom rules.',
  );
  assert.equal(loadedSave.body.rulesLocked, true);
  assert.equal(loadedSave.body.revision, 3);
  await preserved();
  await page.screenshot({ path: join(evidence, 'boards-loaded-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: join(evidence, 'boards-loaded-mobile.png') });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.setViewportSize({ width: 1280, height: 800 });
  pass(
    'Real React explicit save/list/load restored colored cells, custom rules and lock state; stale two-device save rejected with newer original retained, local source/draft unchanged.',
  );

  await authorityWindow(browser);
  // Restart actual PostgreSQL/BFF, not a store object or fake provider.
  compose('stop', 'app-a', 'bff-postgres-a');
  compose('start', 'bff-postgres-a');
  compose('up', '-d', '--wait', '--wait-timeout', '90', 'app-a');
  await poll(async () => assert.equal((await api(page, `/api/boards/${id}`)).status, 200));
  assert.deepEqual((await api(page, `/api/boards/${id}`)).body, loadedSave.body);
  compose('run', '--rm', '--no-deps', 'migrate-a');
  assert.deepEqual(
    (await api(page, `/api/boards/${id}`)).body,
    loadedSave.body,
    'Migration rerun is non-destructive.',
  );
  for (const service of ['identity', 'bff-postgres-a']) {
    await page.route(
      (url) => url.pathname === '/api/boards',
      async (route) => {
        compose('stop', service);
        await route.continue();
      },
      { times: 1 },
    );
    await panel.getByRole('button', { name: 'List account boards' }).click();
    await panel.getByRole('status').filter({ hasText: 'could not be checked' }).waitFor();
    await panel.getByRole('heading', { name: 'Retained account board', exact: true }).waitFor();
    await preserved();
    compose('up', '-d', '--wait', '--wait-timeout', '90', service);
    await poll(async () => {
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await panel.getByRole('button', { name: 'List account boards' }).waitFor({ timeout: 3000 });
    });
    await list();
    assert.deepEqual((await api(page, `/api/boards/${id}`)).body, loadedSave.body);
  }
  pass(
    'Account boards survived PostgreSQL/BFF restarts and migration rerun; real authority/database outages were explicit and recovered without losing editor/local originals.',
  );

  await authorityWindow(browser);
  const originalCookies = await page.context().cookies(apps.a);
  const originalSession = await page.evaluate(async () => (await fetch('/api/session')).json());
  const other = await browser.newContext();
  const stranger = await other.newPage();
  try {
    const username = `board${Date.now()}`;
    const email = `${username}@player-character.test`;
    const password = randomBytes(24).toString('base64url');
    await stranger.goto(apps.a + '/account');
    await stranger
      .getByRole('button', { name: 'Sign in with Player Character', exact: true })
      .click();
    await stranger.waitForURL((url) => url.pathname === '/sign-in');
    await stranger.getByRole('link', { name: 'Create an account', exact: true }).click();
    await stranger.getByLabel('Display name').fill('Disposable board isolation account');
    await stranger.getByLabel('Email', { exact: true }).fill(email);
    await stranger.getByLabel('Username', { exact: true }).fill(username);
    await stranger.getByLabel('Password', { exact: true }).fill(password);
    await stranger.getByRole('button', { name: 'Create account', exact: true }).click();
    await stranger.waitForURL((url) => url.pathname === '/verification-sent');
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
    const verificationPage = await other.newPage();
    await verificationPage.goto(verification);
    await verificationPage.waitForURL((url) => url.searchParams.get('verified') === 'true');
    await verificationPage.close();
    await stranger.getByRole('link', { name: 'Continue to sign in', exact: true }).click();
    await new Promise((resolve) => setTimeout(resolve, 11000));
    await stranger.getByLabel('Username', { exact: true }).fill(username);
    await stranger.getByLabel('Password', { exact: true }).fill(password);
    await stranger.getByRole('button', { name: 'Sign in', exact: true }).click();
    await stranger.waitForURL((url) => url.pathname === '/consent');
    await stranger.getByRole('button', { name: 'Allow sign-in', exact: true }).click();
    await stranger.waitForURL(apps.a + '/');
    assert.deepEqual((await api(stranger, '/api/boards')).body, []);
    const otherSession = await stranger.evaluate(async () => (await fetch('/api/session')).json());
    assert.equal((await api(stranger, `/api/boards/${id}`)).status, 404);
    assert.equal(
      (await api(stranger, `/api/boards/${id}`, 'PUT', { snapshot: changed, revision: 3 })).status,
      404,
    );
    // A real sign-in in another tab replaces the shared BFF cookie. Focus rechecks authority.
    await switchAccount(await other.cookies(apps.a), otherSession.userId);
    await list();
    await panel.getByText('No boards saved to this account.').waitFor();
    await panel.getByRole('heading', { name: 'Retained account board', exact: true }).waitFor();
    await preserved();
    await panel.getByLabel('Account board name').fill('Explicit second-account copy');
    await panel.getByRole('button', { name: 'Save new account board' }).click();
    await panel.getByRole('status').filter({ hasText: 'Account board saved.' }).waitFor();
    const copies = await api(stranger, '/api/boards');
    assert.equal(copies.status, 200);
    assert.deepEqual(
      copies.body.map((entry) => entry.title),
      ['Explicit second-account copy'],
    );
    const secondCopy = copies.body[0];
    const secondSnapshot = (await api(stranger, `/api/boards/${secondCopy.id}`)).body;
    assert.deepEqual(
      secondSnapshot.grid,
      changed.grid,
      'Actual edited cells survived account switching and both dependency outages.',
    );
    assert.deepEqual(secondSnapshot.rules.lifeLikeProfile, changed.rules.lifeLikeProfile);
    await switchAccount(originalCookies, originalSession.userId);
    await list();
    assert.equal((await api(page, `/api/boards/${secondCopy.id}`)).status, 404);
    assert.equal(
      (await api(page, `/api/boards/${secondCopy.id}`, 'PUT', { snapshot: changed, revision: 1 }))
        .status,
      404,
    );
    assert.deepEqual((await api(page, `/api/boards/${id}`)).body, loadedSave.body);
    await preserved();
    pass(
      'Two real registered accounts denied each other board reads/updates; shared-cookie account switching cleared destinations but kept editor/local drafts and required an explicit new-account save.',
    );
  } finally {
    await other.close();
  }
}
