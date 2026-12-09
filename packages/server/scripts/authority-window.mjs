const traces = new WeakMap();
const tracked = new WeakSet();

export async function installAuthorityPacing(context) {
  const browser = context.browser();
  if (!tracked.has(context)) {
    tracked.add(context);
    if (!traces.has(browser)) traces.set(browser, { started: performance.now(), requests: [] });
    const trace = traces.get(browser);
    const requests = new WeakMap();
    context.on('request', (request) => {
      const url = new URL(request.url());
      if (
        !/^\/api\/(?:session(?:\/(?:activity|lifecycle))?|boards(?:\/[^/]+)?)$/.test(url.pathname)
      )
        return;
      const entry = {
        timeMs: Math.round(performance.now() - trace.started),
        host: url.hostname,
        method: request.method(),
        path: url.pathname.replace(/^(\/api\/boards)\/(?!import$)[^/]+$/, '$1/:id'),
      };
      requests.set(request, entry);
      trace.requests.push(entry);
    });
    context.on('response', (response) => {
      const entry = requests.get(response.request());
      if (!entry) return;
      entry.status = response.status();
      entry.durationMs = Math.round(performance.now() - trace.started) - entry.timeMs;
      const headers = response.headers();
      const retry = headers['x-retry-after'] ?? headers['retry-after'];
      if (retry && /^\d+$/.test(retry)) entry.retryAfterSeconds = Number(retry);
    });
    context.on('requestfailed', (request) => {
      const entry = requests.get(request);
      if (entry) entry.failed = true;
    });
  }
  function install() {
    if (window.__lifeVerificationIntervals) return;
    const state = { paused: false };
    const interval = window.setInterval.bind(window);
    window.__lifeVerificationIntervals = state;
    window.setInterval = (callback, milliseconds, ...args) => {
      if (typeof callback !== 'function')
        throw new TypeError('Verification intervals require function callbacks.');
      return interval(() => {
        if (!state.paused) callback(...args);
      }, milliseconds);
    };
  }
  await context.addInitScript(install);
  for (const page of context.pages()) await page.evaluate(install);
}

export function authorityDiagnostics(browser) {
  const requests = traces.get(browser)?.requests ?? [];
  const groups = new Map();
  for (const entry of requests) {
    const key = `${entry.host} ${entry.method} ${entry.path}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const endpoints = [...groups].map(([endpoint, entries]) => {
    let first = 0;
    let peakPerMinute = 0;
    for (let index = 0; index < entries.length; index++) {
      while (entries[index].timeMs - entries[first].timeMs >= 60000) first++;
      peakPerMinute = Math.max(peakPerMinute, index - first + 1);
    }
    return { endpoint, count: entries.length, peakPerMinute };
  });
  return { endpoints, requests };
}

export async function activateDevice(page, accountUrl) {
  await page.goto(accountUrl);
  await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
  await page.bringToFront();
  const continuation = page.getByRole('button', { name: 'Stay signed in', exact: true });
  await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/session/activity' &&
        response.request().method() === 'POST' &&
        response.status() === 200,
    ),
    (await continuation.isVisible())
      ? continuation.click()
      : page.getByRole('button', { name: 'Check session', exact: true }).click(),
  ]);
}

export async function authorityWindow(browser, milliseconds = 71000) {
  const paused = [];
  try {
    for (const context of browser.contexts()) {
      for (const page of context.pages()) {
        await page.evaluate(() => {
          if (!window.__lifeVerificationIntervals)
            throw new Error('Install authority pacing before navigating verification pages.');
          window.__lifeVerificationIntervals.paused = true;
        });
        paused.push(page);
      }
    }
    // Let existing requests and React commits finish; only periodic callbacks pause.
    // Ten seconds drain upstream calls, followed by a full quiet provider minute.
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
  } finally {
    await Promise.all(
      paused
        .filter((page) => !page.isClosed())
        .map((page) =>
          page.evaluate(() => {
            window.__lifeVerificationIntervals.paused = false;
          }),
        ),
    );
  }
}
