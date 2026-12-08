import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function verifyLifecycle({
  page,
  second,
  apps,
  compose,
  poll,
  evidence,
  username,
  password,
  pass,
}) {
  // Compress only this disposable session's remaining lifetime, not provider policy.
  function provider(sql, parameters) {
    const script = `import pg from 'pg';const p=new pg.Pool();try{const r=await p.query(${JSON.stringify(sql)},${JSON.stringify(parameters)});console.log(JSON.stringify(r.rows));}finally{await p.end()}`;
    return JSON.parse(
      compose('exec', '-T', 'identity', 'node', '--input-type=module', '-e', script),
    );
  }
  async function session(target = page, intent) {
    return target.evaluate(async (intent) => {
      const read = await fetch('/api/session');
      const auth = await read.json();
      if (!intent || read.status !== 200) return { status: read.status, body: auth };
      const response = await fetch('/api/session/activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ csrf: auth.csrf, intent }),
      });
      return { status: response.status, body: await response.json() };
    }, intent);
  }
  await Promise.all([page.goto('about:blank'), second.goto('about:blank')]);
  await new Promise((resolve) => setTimeout(resolve, 61000));
  await page.goto(apps.a + '/account');
  await page.getByRole('button', { name: 'Sign in with Player Character', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/sign-in');
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/consent' || url.origin === apps.a);
  if (new URL(page.url()).pathname === '/consent')
    await page.getByRole('button', { name: 'Allow sign-in', exact: true }).click();
  await page.waitForURL(apps.a + '/');
  const providerCookie = (await page.context().cookies()).find(
    (entry) => entry.domain === 'localhost' && /session_token$/.test(entry.name),
  );
  assert.ok(providerCookie?.httpOnly);
  assert.equal(
    providerCookie.expires,
    -1,
    'Local-opt-in identity transport cookie must not expire at the original 15-minute deadline.',
  );
  const cookie = (await page.context().cookies(apps.a)).find(
    (entry) => entry.name === 'life_session',
  );
  assert.ok(cookie);
  const localScript = `import {pool,digest} from './src/config.ts';const p=pool();try{console.log(JSON.stringify((await p.query('SELECT sid FROM app_sessions WHERE id=$1',[digest(${JSON.stringify(cookie.value)})])).rows));}finally{await p.end()}`;
  const [{ sid }] = JSON.parse(
    compose(
      'exec',
      '-T',
      'app-a',
      'node',
      '--import',
      'tsx',
      '--input-type=module',
      '-e',
      localScript,
    ),
  );
  function shorten(seconds) {
    const rows = provider(
      'UPDATE "session" SET "expiresAt"=clock_timestamp()+$2::double precision*interval \'1 second\' WHERE id=$1 RETURNING "expiresAt"',
      [sid, seconds],
    );
    assert.equal(rows.length, 1);
    return Date.parse(rows[0].expiresAt);
  }
  function expires() {
    return Date.parse(
      provider('SELECT "expiresAt" FROM "session" WHERE id=$1', [sid])[0].expiresAt,
    );
  }
  const auth = await session();
  assert.equal(auth.status, 200);
  const cookies = (await page.context().cookies(apps.a))
    .map((entry) => `${entry.name}=${entry.value}`)
    .join('; ');
  const originalExpiry = expires();
  for (const [origin, csrf] of [
    ['https://attacker.example.com', auth.body.csrf],
    [apps.a, 'wrong-session-csrf'],
  ]) {
    const response = await page
      .context()
      .request.post(`http://127.0.0.1:${new URL(apps.a).port}/api/session/activity`, {
        headers: { Host: new URL(apps.a).host, Origin: origin, Cookie: cookies },
        form: { csrf, intent: 'continue' },
      });
    assert.equal(response.status(), 403);
  }
  assert.equal(expires(), originalExpiry, 'Rejected activity cannot extend the provider session.');
  const grid = { '0,0': '#abcdef', '1,0': '#123456', '1,1': '#abcdef' };
  await page.goto(
    apps.a +
      '/play?mode=edit&pattern=' +
      encodeURIComponent(Buffer.from(JSON.stringify(grid)).toString('base64')),
  );
  const panel = page.getByRole('region', { name: 'Account boards (local development)' });
  const name = panel.getByLabel('Account board name');
  await name.waitFor();
  await page.bringToFront();
  const shortened = shorten(300);
  const checked = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/session/lifecycle',
  );
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.equal((await checked).status(), 200);
  assert.equal(expires(), shortened, 'Read-only session checks cannot extend idle expiry.');
  const reported = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/session/activity',
  );
  await name.click();
  await name.fill('Unsaved lifecycle grid');
  assert.equal((await reported).status(), 200);
  assert.ok(expires() - shortened > 500000, 'Genuine visible input extends the provider session.');
  pass(
    'Real provider activity extended only from trusted visible editor input; session reads did not extend.',
  );

  const warningExpiry = shorten(55);
  const warningRead = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/session/lifecycle',
  );
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await warningRead;
  const stay = page.getByRole('button', { name: 'Stay signed in', exact: true });
  await stay.waitFor();
  assert.equal((await session(page, 'activity')).status, 200);
  assert.equal(
    expires(),
    warningExpiry,
    'Ordinary activity cannot bypass the final-minute warning.',
  );
  await page.screenshot({ path: join(evidence, 'session-warning-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await stay.evaluate((button) => {
      const notice = button.closest('section');
      const bounds = button.getBoundingClientRect();
      return (
        notice.scrollHeight <= notice.clientHeight &&
        bounds.top >= 0 &&
        bounds.bottom <= innerHeight
      );
    }),
    true,
    'The mobile warning and continuation action must not be clipped by the flex layout.',
  );
  await page.screenshot({ path: join(evidence, 'session-warning-mobile.png') });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.setViewportSize({ width: 1280, height: 800 });
  const continued = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/session/activity',
  );
  await stay.click();
  assert.equal((await continued).status(), 200);
  await stay.waitFor({ state: 'hidden' });
  assert.ok(expires() - warningExpiry > 800000);
  assert.equal(await name.inputValue(), 'Unsaved lifecycle grid');
  pass(
    'Real final-minute warning resisted ordinary activity; explicit Stay signed in extended the live session on desktop/mobile without replacing editor state.',
  );

  // Force the durable BFF's next check through real provider rotation, then race reads.
  const rotate = `import {pool,settings} from './src/config.ts';import {Store} from './src/store.ts';const p=pool();try{const s=new Store(p,await settings());await s.admit(${JSON.stringify(cookie.value)},async(v)=>{v.expires=Date.now()+60000;return true;});}finally{await p.end()}`;
  compose('exec', '-T', 'app-a', 'node', '--import', 'tsx', '--input-type=module', '-e', rotate);
  const raced = await page.evaluate(async () =>
    Promise.all([0, 1, 2].map(async () => (await fetch('/api/session')).status)),
  );
  assert.deepEqual(raced, [200, 200, 200]);
  const renewedCookie = (await page.context().cookies(apps.a)).find(
    (entry) => entry.name === 'life_session',
  );
  assert.ok(renewedCookie.expires * 1000 > Date.now() + 890000);
  pass(
    'Concurrent real-provider session checks serialized opaque-token rotation and admitted only introspected replacements.',
  );

  const before = await page.evaluate(() => ({
    local: Object.fromEntries(Object.entries(localStorage)),
    session: Object.fromEntries(Object.entries(sessionStorage)),
  }));
  shorten(2);
  const ending = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/session/lifecycle',
  );
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await ending;
  await poll(async () => assert.equal((await session()).status, 401));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await panel.getByRole('status').filter({ hasText: 'No active Game of Life session' }).waitFor();
  assert.equal(
    await page.evaluate(
      async (csrf) =>
        (
          await fetch('/api/session/activity', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ csrf, intent: 'continue' }),
          })
        ).status,
      auth.body.csrf,
    ),
    401,
    'An actual continuation request cannot revive an expired session.',
  );
  assert.deepEqual(
    await page.evaluate(() => ({
      local: Object.fromEntries(Object.entries(localStorage)),
      session: Object.fromEntries(Object.entries(sessionStorage)),
    })),
    before,
  );
  assert.ok(page.url().startsWith(apps.a + '/play?'));
  await second.goto(apps.b + '/account');
  await second.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
  assert.equal((await session(second)).status, 200, 'Another device remains signed in.');
  await page.screenshot({ path: join(evidence, 'session-expired-editor.png') });
  pass(
    'Compressed real idle expiry denied continuation and account access while preserving the mounted playground, browser originals and another device.',
  );
  const peer = await second.context().newPage();
  try {
    await second.goto(
      apps.a +
        '/play?mode=edit&pattern=' +
        encodeURIComponent(Buffer.from(JSON.stringify(grid)).toString('base64')),
    );
    const otherPanel = second.getByRole('region', { name: 'Account boards (local development)' });
    await otherPanel.getByRole('button', { name: 'List account boards' }).waitFor();
    await peer.goto(apps.b + '/account');
    await peer.getByRole('button', { name: 'Sign out', exact: true }).click();
    await peer.getByRole('button', { name: 'Confirm logout', exact: true }).click();
    await peer.waitForURL(apps.b + '/');
    await peer.close();
    await second.bringToFront();
    await otherPanel
      .getByRole('status')
      .filter({ hasText: 'No active Game of Life session' })
      .waitFor({ timeout: 45000 });
    assert.equal((await session(second)).status, 401);
    assert.ok(second.url().startsWith(apps.a + '/play?'));
    await second.screenshot({ path: join(evidence, 'session-cross-app-logout.png') });
    pass(
      'Provider-confirmed logout from app B was observed by the mounted app A playground without reloading or navigating away.',
    );
  } finally {
    if (!peer.isClosed()) await peer.close();
  }
}
