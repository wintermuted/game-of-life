import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { approvedOrigin } from '../cloudflare/src/release.js';

/**
 * Checks anonymous HTTPS readiness of the hosted app at the approved origin.
 *
 * The pages must load as uncached HTML with HSTS, `/health` and `/.env` must be `404`, and the
 * anonymous session must be `401` with a CSRF token and a secure, HTTP-only, `Lax`, host-only
 * `__Host-life_csrf` cookie. Redirects are errors, and each request times out after 2 minutes.
 *
 * @param fetcher - The `fetch` implementation. Defaults to the global `fetch`.
 * @throws `AssertionError` if any check fails.
 */
export async function verifyHosted(fetcher: typeof fetch = fetch): Promise<void> {
  async function request(path: string): Promise<Response> {
    return fetcher(approvedOrigin + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(120000),
    });
  }
  for (const path of ['/', '/play', '/account']) {
    const response = await request(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.ok(response.headers.get('strict-transport-security'));
    await response.body?.cancel();
  }
  assert.equal((await request('/health')).status, 404);
  assert.equal((await request('/.env')).status, 404);
  const anonymous = await request('/api/session');
  assert.equal(anonymous.status, 401);
  const body: unknown = await anonymous.json();
  assert.ok(
    body && typeof body === 'object' && 'authenticated' in body && body.authenticated === false,
  );
  assert.ok(
    body &&
      typeof body === 'object' &&
      'csrf' in body &&
      typeof body.csrf === 'string' &&
      body.csrf,
  );
  const cookies = anonymous.headers.getSetCookie();
  const csrf = cookies.find((cookie) => cookie.startsWith('__Host-life_csrf='));
  assert.ok(csrf);
  assert.match(csrf, /;\s*Secure(?:;|$)/i);
  assert.match(csrf, /;\s*HttpOnly(?:;|$)/i);
  assert.match(csrf, /;\s*SameSite=Lax(?:;|$)/i);
  assert.doesNotMatch(csrf, /;\s*Domain=/i);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await verifyHosted();
  console.log(
    'Anonymous HTTPS consumer readiness passed. Authenticated persistence/expiry/logout/deletion acceptance remains separate.',
  );
}
