import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { identityHarness } from './identity-harness.mjs';
import { verifyLifecycle } from './verify-lifecycle.mjs';

const harness = await identityHarness();
const { run, apps, inbox, evidence, compose, poll } = harness;
const results = [];
const pass = (message) => {
  results.push(message);
  console.log(`PASS: ${message}`);
};
const browser = await chromium.launch({ headless: true });
const first = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const other = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await first.newPage();
const second = await other.newPage();
const username = `lifecycle${Date.now()}`;
const email = `${username}@player-character.test`;
const password = randomBytes(24).toString('base64url');
const errors = [];
for (const target of [page, second]) target.on('pageerror', (error) => errors.push(error.message));
process.env.VITE_LOCAL_IDENTITY = '1';
process.env.VITE_BASE_URL = '/';
const vite = await createServer({
  root: resolve('packages/app'),
  configFile: resolve('packages/app/vite.config.mts'),
  server: { host: '0.0.0.0', port: 0, open: false, hmr: false },
});
async function consent(target, app) {
  await target.waitForURL(
    (url) => url.pathname === '/consent' || (url.origin === apps[app] && url.pathname === '/'),
  );
  if (new URL(target.url()).pathname === '/consent')
    await target.getByRole('button', { name: 'Allow sign-in', exact: true }).click();
  await target.waitForURL(apps[app] + '/');
}
try {
  compose('exec', '-T', 'app-a', 'npm', 'test');
  pass(
    'Focused real PostgreSQL persistence, token rotation serialization, revocation and protocol tests passed.',
  );
  await vite.listen();
  const warmup = await first.newPage();
  try {
    await poll(async () => {
      await warmup.goto(`http://127.0.0.1:${vite.httpServer.address().port}/account`, {
        timeout: 5000,
      });
      await warmup
        .getByRole('heading', { name: 'Account', exact: true })
        .waitFor({ timeout: 5000 });
    });
  } finally {
    await warmup.close();
  }
  process.env.LOCAL_UI_ORIGIN = `http://host.docker.internal:${vite.httpServer.address().port}`;
  compose('up', '-d', '--wait', '--wait-timeout', '90', 'app-a', 'app-b');
  await poll(async () => {
    await page.goto(apps.a + '/account', { timeout: 5000 });
    await page
      .getByRole('button', { name: 'Sign in with Player Character', exact: true })
      .waitFor({ timeout: 5000 });
  });
  await page.getByRole('button', { name: 'Sign in with Player Character', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/sign-in');
  await page.getByRole('link', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Display name').fill('Disposable lifecycle account');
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
  const verifier = await other.newPage();
  await verifier.goto(verification);
  await verifier.waitForURL((url) => url.searchParams.get('verified') === 'true');
  await verifier.close();
  await page.getByRole('link', { name: 'Continue to sign in', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await consent(page, 'a');
  await page.getByLabel(username, { exact: true }).waitFor();
  assert.equal(
    (await page.evaluate(async () => (await fetch('/api/session')).json())).username,
    username,
  );
  pass(
    'Actual signup, inbox verification and signed preferred_username display were exercised without a fake provider.',
  );
  for (const app of ['a', 'b']) {
    await second.goto(apps[app] + '/account');
    await second
      .getByRole('button', { name: 'Sign in with Player Character', exact: true })
      .click();
    await second.waitForURL(
      (url) =>
        ['/sign-in', '/consent'].includes(url.pathname) ||
        (url.origin === apps[app] && url.pathname === '/'),
    );
    if (new URL(second.url()).pathname === '/sign-in') {
      await new Promise((resolve) => setTimeout(resolve, 11000));
      await second.getByLabel('Username', { exact: true }).fill(username);
      await second.getByLabel('Password', { exact: true }).fill(password);
      await second.getByRole('button', { name: 'Sign in', exact: true }).click();
    }
    await consent(second, app);
  }
  await page.goto(apps.a + '/account');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm logout', exact: true }).click();
  await page.waitForURL(apps.a + '/');
  await verifyLifecycle({ ...harness, page, second, username, password, pass });
  assert.deepEqual(errors, []);
  await writeFile(
    join(evidence, 'results.json'),
    JSON.stringify(
      {
        project: run.project,
        revision: run.revision,
        providerPatched: process.env.LIFE_PROVIDER_PATCHED === '1',
        providerPatchSha256: run.providerPatchSha256,
        suite: 'session-lifecycle',
        results,
      },
      null,
      2,
    ),
  );
} catch (error) {
  await harness.failureEvidence();
  const url = new URL(page.url());
  console.error('Failed lifecycle page:', url.origin + url.pathname);
  console.error('Visible diagnostic:', (await page.locator('body').innerText()).slice(0, 1000));
  console.error('BFF failure categories:', compose('logs', '--tail', '30', 'app-a', 'app-b'));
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
  await vite.close();
}
