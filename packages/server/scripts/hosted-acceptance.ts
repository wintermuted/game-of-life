import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { verifyHosted } from './verify-hosted.js';
import {
  acceptanceApproval,
  acceptanceCredentials,
  approvalDigest,
  approvedIssuer,
  approvedOrigin,
  pendingHostedEvidence,
  type AcceptanceApproval,
  type AcceptanceFixture,
} from './hosted-acceptance-contract.js';
import {
  boardSnapshot,
  verifyEditorReplacement,
  verifyHostedBoards,
  type BoardApi,
} from './hosted-acceptance-boards.js';

export function approvedAuthorization(url: URL, approval: AcceptanceApproval): void {
  assert.equal(url.origin + url.pathname, approvedIssuer + '/oauth2/authorize');
  for (const [key, expected] of [
    ['client_id', approval.clientId],
    ['redirect_uri', approvedOrigin + '/callback'],
    ['response_type', 'code'],
    ['scope', 'openid'],
    ['code_challenge_method', 'S256'],
  ]) {
    assert.deepStrictEqual(url.searchParams.getAll(key), [expected]);
  }
  for (const key of ['state', 'nonce', 'code_challenge']) {
    assert.equal(url.searchParams.getAll(key).length, 1);
    assert.ok(url.searchParams.get(key));
  }
  assert.match(url.searchParams.get('code_challenge') ?? '', /^[A-Za-z0-9_-]{43}$/);
}

export function boardApi(page: Page): BoardApi {
  return async (path, method = 'GET', payload): ReturnType<BoardApi> => {
    assert.ok(/^\/api\/boards(?:\/[a-zA-Z0-9-]+)?$/.test(path));
    return page.evaluate(
      async ({ path, method, payload }) => {
        const session = await (await fetch('/api/session')).json();
        const response = await fetch(path, {
          method,
          headers: { 'X-CSRF-Token': session.csrf, 'Content-Type': 'application/json' },
          ...(payload ? { body: JSON.stringify(payload) } : {}),
        });
        if (response.headers.get('cache-control') !== 'no-store')
          throw new Error('Missing private no-store boundary.');
        return { status: response.status, body: await response.json() };
      },
      { path, method, payload },
    );
  };
}

async function boundSession(page: Page, fixture: AcceptanceFixture): Promise<void> {
  const session = await page.evaluate(async () => {
    const response = await fetch('/api/session');
    return { status: response.status, body: await response.json() };
  });
  assert.equal(session.status, 200);
  assert.equal(session.body.authenticated, true);
  assert.equal(session.body.userId, fixture.userId);
  assert.equal(session.body.username, fixture.username);
  const cookie = (await page.context().cookies(approvedOrigin)).find(
    (entry) => entry.name === '__Host-life_session',
  );
  assert.ok(cookie?.secure && cookie.httpOnly);
  assert.equal(cookie.sameSite, 'Lax');
  assert.equal(cookie.domain, new URL(approvedOrigin).hostname);
  assert.equal(cookie.path, '/');
}

async function signIn(
  context: BrowserContext,
  approval: AcceptanceApproval,
  fixture: AcceptanceFixture,
  password: string,
): Promise<Page> {
  const page = await context.newPage();
  let authorization: URL | undefined;
  let callbackUrl: URL | undefined;
  page.on('request', (request): void => {
    if (!request.isNavigationRequest()) return;
    const url = new URL(request.url());
    if (
      url.origin === new URL(approvedIssuer).origin &&
      url.pathname === '/api/auth/oauth2/authorize'
    )
      authorization = url;
    if (url.origin === approvedOrigin && url.pathname === '/callback') callbackUrl = url;
  });
  await page.goto(approvedOrigin + '/account');
  await page.getByRole('button', { name: 'Sign in with Player Character', exact: true }).click();
  await page.waitForURL(
    (url) => url.origin === new URL(approvedIssuer).origin && url.pathname === '/sign-in',
  );
  assert.ok(authorization);
  approvedAuthorization(authorization, approval);
  await page.getByLabel('Username', { exact: true }).fill(fixture.username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(
    (url) =>
      (url.origin === new URL(approvedIssuer).origin && url.pathname === '/consent') ||
      (url.origin === approvedOrigin && url.pathname === '/'),
  );
  if (new URL(page.url()).pathname === '/consent')
    await page.getByRole('button', { name: 'Allow sign-in', exact: true }).click();
  await page.waitForURL(approvedOrigin + '/');
  assert.ok(callbackUrl);
  assert.deepStrictEqual(callbackUrl.searchParams.getAll('iss'), [approvedIssuer]);
  assert.equal(callbackUrl.searchParams.getAll('state').length, 1);
  assert.ok(callbackUrl.searchParams.get('code'));
  await boundSession(page, fixture);
  assert.equal((await context.request.get(callbackUrl.href, { maxRedirects: 0 })).status(), 400);
  return page;
}

async function negativeGuards(context: BrowserContext): Promise<void> {
  const anonymous = await context.request.get(approvedOrigin + '/api/session');
  assert.equal(anonymous.status(), 401);
  const { csrf: validCsrf }: { csrf: string } = await anonymous.json();
  assert.ok(validCsrf);
  for (const [origin, csrf] of [
    ['https://untrusted.invalid', validCsrf],
    [approvedOrigin, 'missing'],
  ]) {
    assert.equal(
      (
        await context.request.post(approvedOrigin + '/login', {
          headers: { Origin: origin },
          form: { csrf },
          maxRedirects: 0,
        })
      ).status(),
      403,
    );
  }
  assert.equal(
    (
      await context.request.post(approvedOrigin + '/backchannel', {
        form: { logout_token: 'invalid' },
        maxRedirects: 0,
      })
    ).status(),
    400,
  );
}

export async function runHostedAcceptance(): Promise<void> {
  // Approval and credentials are validated before any browser or network activity.
  const approval = acceptanceApproval(
    JSON.parse(process.env.HOSTED_ACCEPTANCE_APPROVAL ?? 'null'),
    {
      revision: process.env.HOSTED_ACCEPTANCE_REVISION ?? '',
      approvalReference: process.env.HOSTED_ACCEPTANCE_REFERENCE ?? '',
      execute: process.env.HOSTED_ACCEPTANCE_EXECUTE ?? '',
      destructive: process.env.HOSTED_ACCEPTANCE_DESTRUCTIVE ?? '',
      runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? '',
    },
  );
  const credentials = acceptanceCredentials(
    JSON.parse(process.env.HOSTED_ACCEPTANCE_CREDENTIALS ?? 'null'),
    approval,
  );
  const checks: string[] = [];
  let phase = 'anonymous-https';
  let status = 'failed';
  const browser = await chromium.launch({ headless: true });
  try {
    await verifyHosted();
    checks.push('anonymous-https');
    const contexts = await Promise.all(
      [0, 1].map(() =>
        browser.newContext({
          ignoreHTTPSErrors: false,
          serviceWorkers: 'block',
        }),
      ),
    );
    for (const context of contexts) {
      context.setDefaultTimeout(30000);
      await context.route('**/*', async (route): Promise<void> => {
        const url = new URL(route.request().url());
        if ([approvedOrigin, new URL(approvedIssuer).origin].includes(url.origin))
          await route.continue();
        else await route.abort('blockedbyclient');
      });
    }
    phase = 'origin-csrf-invalid-backchannel';
    await negativeGuards(contexts[0]);
    checks.push(phase);
    const pages: Page[] = [];
    for (const [index, fixture] of approval.fixtures.entries()) {
      phase = 'sign-in';
      pages.push(
        await signIn(contexts[index], approval, fixture, credentials[fixture.fixtureId].password),
      );
    }
    checks.push('two-fixture-sign-in-cookies-callback-replay');
    phase = 'private-boards';
    for (const [index, page] of pages.entries()) {
      await boundSession(page, approval.fixtures[index]);
      const api = boardApi(page);
      assert.equal((await api('/api/boards')).status, 200);
      await page.goto(
        approvedOrigin +
          '/play?mode=edit&pattern=' +
          encodeURIComponent(Buffer.from(JSON.stringify({ '0,0': '#abcdef' })).toString('base64')),
      );
      const panel = page.getByRole('region', { name: /Account boards/ });
      const title = `Hosted acceptance ${process.env.GITHUB_RUN_ID}-${index}`;
      await panel.getByLabel('Account board name').fill(title);
      const [saved] = await Promise.all([
        page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === '/api/boards' &&
            response.request().method() === 'POST',
        ),
        panel.getByRole('button', { name: 'Save new account board', exact: true }).click(),
      ]);
      assert.equal(saved.status(), 201);
      const board: { id: string; revision: number } = await saved.json();
      assert.match(board.id, /^[a-f0-9-]{36}$/);
      assert.equal(board.revision, 1);
      const original = boardSnapshot((await api(`/api/boards/${board.id}`)).body);
      assert.deepStrictEqual(original.grid, { '0,0': '#abcdef' });
      await page.goto(
        approvedOrigin +
          '/play?mode=edit&pattern=' +
          encodeURIComponent(Buffer.from(JSON.stringify({ '4,5': '#123456' })).toString('base64')),
      );
      await page.locator('.code-block code.language-json').waitFor();
      await verifyEditorReplacement(
        async (): Promise<unknown> =>
          JSON.parse(
            (await page.locator('.code-block code.language-json').textContent()) ?? 'null',
          ),
        async (): Promise<void> => {
          await panel.getByRole('button', { name: 'List account boards', exact: true }).click();
          await panel.getByRole('button', { name: `Load ${title}`, exact: true }).click();
          await panel.getByRole('button', { name: 'Replace editor with account board' }).click();
          await panel.getByRole('status').filter({ hasText: 'loaded into the editor' }).waitFor();
        },
        original.grid,
      );
      const currentSession = await contexts[index].request.get(approvedOrigin + '/api/session');
      assert.equal(currentSession.status(), 200);
      const { csrf: validCsrf }: { csrf: string } = await currentSession.json();
      assert.ok(validCsrf);
      for (const headers of [
        { Origin: approvedOrigin, 'X-CSRF-Token': 'invalid' },
        { Origin: 'https://untrusted.invalid', 'X-CSRF-Token': validCsrf },
      ]) {
        assert.equal(
          (
            await contexts[index].request.post(approvedOrigin + '/api/boards', {
              headers,
              data: { snapshot: original },
              maxRedirects: 0,
            })
          ).status(),
          403,
        );
      }
      await verifyHostedBoards(api, boardApi(pages[1 - index]), board.id, original);
      await page.reload();
      assert.equal((await api(`/api/boards/${board.id}`)).status, 200);
    }
    checks.push('ui-save-list-load-revisions-import-receipts-bidirectional-opaque-user-isolation');
    phase = 'provider-confirmed-logout';
    await pages[0].goto(approvedOrigin + '/account');
    await pages[0].getByRole('button', { name: 'Sign out', exact: true }).click();
    await pages[0].waitForURL(
      (url) => url.origin === new URL(approvedIssuer).origin && url.pathname === '/sign-out',
    );
    const [completion] = await Promise.all([
      pages[0].waitForResponse((response) => {
        const url = new URL(response.url());
        return url.origin === approvedOrigin && url.pathname === '/logged-out';
      }),
      pages[0].getByRole('button', { name: 'Confirm logout', exact: true }).click(),
    ]);
    assert.equal(completion.status(), 303);
    await pages[0].waitForURL(approvedOrigin + '/');
    assert.equal((await contexts[0].request.get(approvedOrigin + '/api/session')).status(), 401);
    await boundSession(pages[1], approval.fixtures[1]);
    checks.push(phase);
    status = 'passed-scoped';
  } catch {
    // Playwright diagnostics can embed credentials, callback URLs and private board contents.
    console.error(
      `Hosted acceptance failed in fixed phase: ${phase}. No private diagnostics saved.`,
    );
    process.exitCode = 1;
  } finally {
    await browser.close();
    await mkdir('tmp/hosted-acceptance', { recursive: true });
    await writeFile(
      'tmp/hosted-acceptance/acceptance.json',
      JSON.stringify(
        {
          schemaVersion: 1,
          kind: 'hosted-acceptance',
          revision: approval.revision,
          workflow: '.github/workflows/hosted-acceptance.yml',
          runId: process.env.GITHUB_RUN_ID ?? null,
          runAttempt: 1,
          origin: approvedOrigin,
          issuer: approvedIssuer,
          approvalDigest: approvalDigest(approval),
          status,
          hostedAcceptanceComplete: false,
          checks,
          pending: pendingHostedEvidence,
        },
        null,
        2,
      ),
    );
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    await runHostedAcceptance();
  } catch {
    console.error(
      'Hosted acceptance refused or unavailable; no credentials or private diagnostics emitted.',
    );
    process.exitCode = 1;
  }
}
