import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { verifyUi } from './verify-ui.mjs';

const state = process.env.LIFE_STATE;
const run = JSON.parse(await readFile(join(state, 'run.json'), 'utf8'));
assert.match(run.project, /^life-identity-[a-f0-9]{12}$/);
const source = join(state, 'provider');
const identity = `http://localhost:${run.ports[0]}`;
const inbox = `http://localhost:${run.ports[1]}`;
const apps = {
  a: `http://app-a.localhost:${run.ports[2]}`,
  b: `http://app-b.localhost:${run.ports[3]}`,
};
const results = [];
const evidence = join(state, 'evidence');
await mkdir(evidence, { recursive: true });
function pass(message) {
  results.push(message);
  console.log(`PASS: ${message}`);
}
function compose(...args) {
  return execFileSync(
    'docker',
    [
      'compose',
      '--project-directory',
      source,
      '--env-file',
      join(source, '.env'),
      '-p',
      run.project,
      '-f',
      join(source, 'compose.yaml'),
      '-f',
      join(source, 'compose.examples.yaml'),
      '-f',
      join(process.env.BFF_SOURCE, 'compose.identity.yaml'),
      ...(process.env.LIFE_CI === '1'
        ? ['-f', join(process.env.BFF_SOURCE, 'compose.identity.ci.yaml')]
        : []),
      ...args,
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
}
async function poll(check) {
  let last;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      return await check();
    } catch (error) {
      last = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw last;
}
function db(app, sql, parameters = []) {
  const script = `import {pool} from './src/config.ts';const p=pool();try{const r=await p.query(${JSON.stringify(sql)},${JSON.stringify(parameters)});console.log(JSON.stringify(r.rows));}finally{await p.end()}`;
  return JSON.parse(
    compose(
      'exec',
      '-T',
      `app-${app}`,
      'node',
      '--import',
      'tsx',
      '--input-type=module',
      '-e',
      script,
    ),
  );
}
function transaction(app, id) {
  const script = `import {settings,pool,digest} from './src/config.ts';import {Store} from './src/store.ts';const p=pool();try{const s=new Store(p,await settings());const r=await p.query('SELECT encrypted FROM oidc_transactions WHERE id=$1',[digest(${JSON.stringify(id)})]);console.log(JSON.stringify(await s.open(r.rows[0].encrypted)));}finally{await p.end()}`;
  return JSON.parse(
    compose(
      'exec',
      '-T',
      `app-${app}`,
      'node',
      '--import',
      'tsx',
      '--input-type=module',
      '-e',
      script,
    ),
  );
}
function sessionRows(app, cookie) {
  return db(
    app,
    "SELECT user_id,issuer,client_id,sid FROM app_sessions WHERE id=encode(sha256(convert_to($1,'UTF8')),'hex')",
    [cookie.value],
  );
}
async function protectedAccess(page, app, expected) {
  const result = await page.evaluate(async () => {
    const response = await fetch('/protected');
    return {
      status: response.status,
      body: await response.json(),
      cache: response.headers.get('cache-control'),
    };
  });
  assert.equal(new URL(page.url()).origin, apps[app]);
  assert.equal(result.status, expected, JSON.stringify(result.body));
  assert.equal(result.cache, 'no-store');
  return result.body;
}
const browser = await chromium.launch({ headless: true });
const device = await browser.newContext();
const other = await browser.newContext();
const page = await device.newPage();
const second = await other.newPage();
const errors = [];
for (const target of [page, second]) target.on('pageerror', (error) => errors.push(error.message));
const username = `life${Date.now()}`;
const email = `${username}@player-character.test`;
const password = randomBytes(24).toString('base64url');
async function accept(target) {
  if (new URL(target.url()).pathname === '/consent') {
    await target.getByRole('button', { name: 'Allow sign-in', exact: true }).click();
  }
}
async function login(target, app, credentials = false) {
  await target.goto(apps[app]);
  await target.getByRole('button', { name: 'Sign in with Player Character', exact: true }).click();
  await target.waitForURL(
    (url) => ['/sign-in', '/consent'].includes(url.pathname) || url.origin === apps[app],
  );
  if (new URL(target.url()).pathname === '/sign-in') {
    assert.ok(credentials, 'SSO must not prompt again.');
    // Respect the provider's persisted credential rate policy.
    await new Promise((resolve) => setTimeout(resolve, 11000));
    await target.getByLabel('Username', { exact: true }).fill(username);
    await target.getByLabel('Password', { exact: true }).fill(password);
    await target.getByRole('button', { name: 'Sign in', exact: true }).click();
    await target.waitForURL((url) => url.pathname === '/consent' || url.origin === apps[app]);
  }
  await accept(target);
  await target.waitForURL(apps[app] + '/');
  return protectedAccess(target, app, 200);
}
async function logout(target) {
  await target.goto(apps.a);
  await target
    .getByRole('button', { name: 'Sign out of this browser session', exact: true })
    .click();
  await target.getByRole('button', { name: 'Confirm logout', exact: true }).click();
  await target.waitForURL((url) => url.origin === apps.a && url.pathname === '/logged-out');
  await target.getByRole('status').filter({ hasText: 'identity provider ended' }).waitFor();
}
async function begin(context, target) {
  await target.goto(apps.a);
  const csrf = await target.locator('input[name="csrf"]').inputValue();
  const cookies = (await context.cookies(apps.a))
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join('; ');
  const response = await context.request.post(`http://127.0.0.1:${run.ports[2]}/login`, {
    headers: { Host: new URL(apps.a).host, Origin: apps.a, Cookie: cookies },
    form: { csrf },
    maxRedirects: 0,
  });
  assert.equal(response.status(), 303);
  const header = response.headers()['set-cookie'].split(';')[0];
  const separator = header.indexOf('=');
  await context.addCookies([
    {
      name: header.slice(0, separator),
      value: header.slice(separator + 1),
      url: apps.a,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  return new URL(response.headers().location);
}
try {
  compose('exec', '-T', 'app-a', 'npm', 'test');
  pass(
    'Focused signed-JOSE and real PostgreSQL transaction/mapping/ownership/replay/rotation/race tests passed.',
  );
  await page.goto(apps.a);
  const rejected = await device.request.post(`http://127.0.0.1:${run.ports[2]}/login`, {
    headers: { Host: new URL(apps.a).host, Origin: 'https://attacker.example.com' },
    form: { csrf: 'missing' },
    maxRedirects: 0,
  });
  assert.equal(rejected.status(), 403);
  for (const [contentType, data, message] of [
    ['application/json', '{}', 'Expected form body.'],
    ['application/x-www-form-urlencoded', 'value=' + 'x'.repeat(16385), 'Body exceeds 16 KB.'],
  ]) {
    const invalid = await device.request.post(`http://127.0.0.1:${run.ports[2]}/login`, {
      headers: { Host: new URL(apps.a).host, Origin: apps.a, 'content-type': contentType },
      data,
      maxRedirects: 0,
    });
    assert.equal(invalid.status(), 400);
    assert.deepStrictEqual(await invalid.json(), { error: message });
  }
  pass(
    'Malformed and oversized form requests returned specific 400 errors, not outage/retry messages.',
  );
  await page.getByRole('button', { name: 'Sign in with Player Character' }).click();
  await page.waitForURL((url) => url.pathname === '/sign-in');
  await page.getByRole('link', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Display name').fill('Disposable compatibility account');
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
  const verificationPage = await other.newPage();
  await verificationPage.goto(verification);
  await verificationPage.waitForURL((url) => url.searchParams.get('verified') === 'true');
  await verificationPage.close();
  await page.getByRole('link', { name: 'Continue to sign in', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/consent');
  const flow = (await device.cookies(apps.a)).find((cookie) => cookie.name === 'life_flow');
  const verifier = transaction('a', flow.value).verifier;
  let firstCode;
  const capture = (request) => {
    const url = new URL(request.url());
    if (url.origin === apps.a && url.pathname === '/callback')
      firstCode = url.searchParams.get('code');
  };
  page.on('request', capture);
  await accept(page);
  await page.waitForURL(apps.a + '/');
  page.off('request', capture);
  const firstIdentity = await protectedAccess(page, 'a', 200);
  assert.ok(firstCode);
  await page.screenshot({ path: join(evidence, 'diagnostic-a.png') });
  pass(
    'Actual browser signup, separate local inbox verification, credential login, consent and S256/JWKS callback into Game of Life BFF.',
  );
  const credentials = JSON.parse(
    await readFile(join(state, 'identity', 'clients', 'a', 'client.json'), 'utf8'),
  );
  const reused = await fetch(`${identity}/api/auth/oauth2/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: firstCode,
      code_verifier: verifier,
      redirect_uri: apps.a + '/callback',
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
    }),
  });
  assert.equal(reused.status, 400);
  assert.equal((await reused.json()).error, 'invalid_grant');
  await protectedAccess(page, 'a', 401);
  const restored = await login(page, 'a');
  assert.equal(restored.userId, firstIdentity.userId);
  await login(page, 'b');
  const aCookie = (await device.cookies(apps.a)).find((cookie) => cookie.name === 'life_session');
  const bCookie = (await device.cookies(apps.b)).find((cookie) => cookie.name === 'life_session');
  assert.equal(aCookie.domain, 'app-a.localhost');
  assert.equal(bCookie.domain, 'app-b.localhost');
  assert.ok(aCookie.httpOnly && bCookie.httpOnly);
  assert.equal(aCookie.sameSite, 'Lax');
  assert.equal(bCookie.sameSite, 'Lax');
  assert.equal(
    aCookie.secure || bCookie.secure,
    false,
    'HTTP harness is not production cookie evidence.',
  );
  assert.equal(
    (await device.cookies(apps.a)).some((cookie) => cookie.value === bCookie.value),
    false,
  );
  assert.equal(
    (await device.cookies(apps.b)).some((cookie) => cookie.value === aCookie.value),
    false,
  );
  const aRow = sessionRows('a', aCookie)[0];
  const bRow = sessionRows('b', bCookie)[0];
  assert.equal(aRow.sid, bRow.sid);
  assert.equal(aRow.issuer, bRow.issuer);
  assert.notEqual(aRow.client_id, bRow.client_id);
  assert.notEqual(aRow.user_id, bRow.user_id);
  assert.equal(
    db('a', 'SELECT subject FROM app_users WHERE id=$1', [aRow.user_id])[0].subject,
    db('b', 'SELECT subject FROM app_users WHERE id=$1', [bRow.user_id])[0].subject,
  );
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  pass(
    'Real code reuse rejected/revoked; re-login preserved mapping; independent client SSO, separate PostgreSQL identities, host-only HttpOnly cookie isolation and zero browser token storage.',
  );
  await login(second, 'a', true);
  await login(second, 'b');
  const otherCookie = (await other.cookies(apps.a)).find(
    (cookie) => cookie.name === 'life_session',
  );
  assert.notEqual(sessionRows('a', otherCookie)[0].sid, aRow.sid);
  assert.equal(sessionRows('a', otherCookie)[0].user_id, aRow.user_id);
  const idpOnly = await other.storageState();
  idpOnly.cookies = idpOnly.cookies.filter((cookie) => cookie.domain === 'localhost');
  idpOnly.origins = [];
  for (const negative of [
    'missing-state',
    'tampered-state',
    'wrong-response-issuer',
    'wrong-nonce',
    'wrong-pkce',
  ]) {
    const context = await browser.newContext({ storageState: idpOnly });
    try {
      const target = await context.newPage();
      const authorize = await begin(context, target);
      if (negative === 'wrong-nonce') authorize.searchParams.set('nonce', 'wrong-nonce');
      if (negative === 'wrong-pkce')
        authorize.searchParams.set('code_challenge', randomBytes(32).toString('base64url'));
      const response = await context.request.get(authorize.href, { maxRedirects: 0 });
      assert.equal(response.status(), 302);
      const callback = new URL(response.headers().location);
      if (negative === 'missing-state') callback.searchParams.delete('state');
      if (negative === 'tampered-state') callback.searchParams.set('state', 'wrong-state');
      if (negative === 'wrong-response-issuer')
        callback.searchParams.set('iss', 'https://wrong.example.com');
      assert.equal((await target.goto(callback.href)).status(), 400, negative);
      assert.equal(
        (await target.goto(callback.href)).status(),
        400,
        'Consumed callback must not replay.',
      );
      assert.equal(
        (await context.cookies(apps.a)).some((cookie) => cookie.name === 'life_session'),
        false,
      );
    } finally {
      await context.close();
    }
    pass(`Live provider callback rejected ${negative}, including repeated callback.`);
  }
  compose('restart', 'identity', 'bff-postgres-a', 'bff-postgres-b');
  await poll(async () => assert.ok((await fetch(identity + '/health')).ok));
  compose('restart', 'app-a', 'app-b');
  await poll(async () => {
    await second.goto(apps.a);
    await protectedAccess(second, 'a', 200);
  });
  await poll(() => page.goto(apps.b));
  await protectedAccess(page, 'b', 200);
  assert.equal(sessionRows('a', otherCookie)[0].user_id, aRow.user_id);
  pass(
    'Identity, both PostgreSQL stores and both BFF restarts preserved provider keys/cookies, encrypted sessions and immutable mappings.',
  );
  await logout(page);
  for (const app of ['a', 'b']) {
    assert.equal(
      db(app, 'SELECT count(*)::int AS count FROM app_sessions WHERE sid=$1', [aRow.sid])[0].count,
      0,
    );
    assert.equal(
      db(app, 'SELECT count(*)::int AS count FROM logout_replay WHERE sid=$1', [aRow.sid])[0].count,
      1,
    );
    await page.goto(apps[app]);
    await protectedAccess(page, app, 401);
    await second.goto(apps[app]);
    await protectedAccess(second, app, 200);
  }
  pass(
    'Native confirmed current-provider-session logout delivered genuine signed TLS callbacks to both BFFs; only matching sid revoked, other device valid in both apps.',
  );
  await login(page, 'a', true);
  await login(page, 'b');
  const missedCookie = (await device.cookies(apps.b)).find(
    (cookie) => cookie.name === 'life_session',
  );
  const missedSid = sessionRows('b', missedCookie)[0].sid;
  compose('stop', 'app-b');
  await logout(page);
  compose('up', '-d', '--no-deps', '--wait', '--wait-timeout', '90', 'app-b');
  await poll(async () =>
    assert.equal(
      db('b', 'SELECT count(*)::int AS count FROM app_sessions WHERE sid=$1', [missedSid])[0].count,
      1,
    ),
  );
  assert.equal(
    db('b', 'SELECT count(*)::int AS count FROM logout_replay WHERE sid=$1', [missedSid])[0].count,
    0,
  );
  await poll(() => page.goto(apps.b));
  await protectedAccess(page, 'b', 401);
  assert.equal(
    db('b', 'SELECT count(*)::int AS count FROM app_sessions WHERE sid=$1', [missedSid])[0].count,
    0,
  );
  await second.goto(apps.b);
  await protectedAccess(second, 'b', 200);
  pass(
    'B truly missed callback while stopped; durable session survived notification but next protected request authoritatively denied/deleted it, other device retained.',
  );
  compose('stop', 'identity');
  await protectedAccess(second, 'b', 503);
  assert.ok(sessionRows('a', otherCookie)[0]);
  compose('start', 'identity');
  await poll(async () => {
    await protectedAccess(second, 'b', 200);
  });
  pass(
    'Authority outage returned explicit no-store 503 and recovery retained the valid durable session.',
  );
  const negativeTls = compose(
    'exec',
    '-T',
    'identity',
    'node',
    '-e',
    "for(const body of ['', 'logout_token=invalid']){const r=await fetch('https://app-a.example.com:3443/backchannel',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});console.log(r.status)}",
  );
  assert.deepStrictEqual(negativeTls.trim().split(/\s+/), ['400', '400']);
  assert.deepStrictEqual(errors, []);
  pass('Real TLS back-channel missing/malformed-token negatives passed; no browser script errors.');
  await verifyUi({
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
  });
  assert.deepStrictEqual(errors, []);
  await writeFile(
    join(evidence, 'results.json'),
    JSON.stringify(
      {
        project: run.project,
        revision: run.revision,
        origins: { identity, inbox, ...apps },
        results,
        limits: [
          'Local HTTP app cookies are non-Secure.',
          'No production/hosted acceptance.',
          'Signed fixture negatives are separate from live-provider gates.',
        ],
      },
      null,
      2,
    ),
  );
} catch (error) {
  const failedUrl = new URL(page.url());
  console.error('Failed page:', failedUrl.origin + failedUrl.pathname);
  console.error('Visible diagnostic:', (await page.locator('body').innerText()).slice(0, 800));
  // BFF logs contain fixed error categories/statuses, not provider tokens or credentials.
  console.error('BFF failure categories:', compose('logs', '--tail', '20', 'app-a'));
  await writeFile(
    join(evidence, 'results.json'),
    JSON.stringify(
      {
        project: run.project,
        revision: run.revision,
        status: 'failed',
        completed: results,
      },
      null,
      2,
    ),
  );
  throw error;
} finally {
  await browser.close();
}
