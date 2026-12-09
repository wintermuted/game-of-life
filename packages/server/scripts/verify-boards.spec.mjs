import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { createServer as createHttpServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import {
  authorityDiagnostics,
  authorityWindow,
  installAuthorityPacing,
  activateDevice,
} from './authority-window.mjs';

test('device pacing uses genuine activity clicks and waits for successful POST acknowledgment', async () => {
  const activity = [];
  const server = createHttpServer(async (request, response) => {
    if (request.url === '/api/session/activity') {
      let body = '';
      for await (const chunk of request) body += chunk;
      activity.push({ method: request.method, ...JSON.parse(body) });
      response.setHeader('content-type', 'application/json');
      response.end('{}');
      return;
    }
    const continuation = request.url.includes('continue');
    response.setHeader('content-type', 'text/html');
    response.end(`<button>Sign out</button><button id="activity">${continuation ? 'Stay signed in' : 'Check session'}</button>
      <script>document.getElementById('activity').onclick = event => fetch('/api/session/activity', {
        method: 'POST', body: JSON.stringify({ trusted: event.isTrusted, continuation: ${continuation} })
      });</script>`);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const browser = await chromium.launch({ headless: true });
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const page = await browser.newPage();
    await activateDevice(page, `http://127.0.0.1:${address.port}/account`);
    await activateDevice(page, `http://127.0.0.1:${address.port}/account?continue`);
    assert.deepStrictEqual(activity, [
      { method: 'POST', trusted: true, continuation: false },
      { method: 'POST', trusted: true, continuation: true },
    ]);
  } finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('quota windows stop real browser polling and resume every editor without changing clocks', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const pages = [];
    for (let index = 0; index < 3; index++) {
      const context = await browser.newContext();
      await installAuthorityPacing(context);
      const page = await context.newPage();
      await page.evaluate(() => {
        window.polls = 0;
        window.editor = 'unsaved colored grid';
        setInterval(() => window.polls++, 20);
      });

      pages.push(page);
    }
    for (let index = 0; index < 3; index++) {
      const quiet = authorityWindow(browser, 2000);
      await Promise.all(
        pages.map((page) => page.waitForFunction(() => window.__lifeVerificationIntervals.paused)),
      );
      const before = await Promise.all(pages.map((page) => page.evaluate(() => window.polls)));
      const started = Date.now();
      await delay(150);
      for (const [position, page] of pages.entries()) {
        assert.equal(await page.evaluate(() => window.polls), before[position]);
        assert.ok((await page.evaluate(() => Date.now())) >= started + 100);
        assert.equal(await page.evaluate(() => window.editor), 'unsaved colored grid');
      }
      await quiet;
      await delay(100);
      for (const [position, page] of pages.entries()) {
        assert.ok((await page.evaluate(() => window.polls)) > before[position]);
      }
    }
  } finally {
    await browser.close();
  }
});

test('in-flight commits and retry-paced recovery preserve the editor and later interactions', async () => {
  let release;
  let readyAt = 0;
  const responseReady = new Promise((resolve) => {
    release = resolve;
  });
  const fixture = `
          import React, { useLayoutEffect, useState } from 'react';
          import { createRoot } from 'react-dom/client';
          window.events = [];
          function Probe() {
            const [status, setStatus] = useState('ready');
            const [clicks, setClicks] = useState(0);
            useLayoutEffect(() => { window.events.push(['commit', status, clicks]); });
            async function request(path) {
              try {
                const response = await fetch(path);
                window.events.push(['settled', response.status]);
                if (!response.ok) throw new Error('Unavailable');
                await response.json();
                setStatus('saved');
              } catch {
                window.events.push(['dispatch-unavailable']);
                setStatus('unavailable');
              }
            }
            return React.createElement('main', null,
              React.createElement('input', { defaultValue: 'unsaved colored grid' }),
              React.createElement('output', null, status + ':' + clicks),
              React.createElement('button', { onClick: () => void request('/api/boards') }, 'Save'),
              React.createElement('button', { onClick: () => void request('/api/session/activity') }, 'Outage'),
              React.createElement('button', { onClick: () => void request('/api/session/lifecycle') }, 'Recover'),
              React.createElement('button', { onClick: () => setClicks(value => value + 1) }, 'Increment'));
          }
          createRoot(document.getElementById('root')).render(React.createElement(Probe));
        `;
  const server = await createServer({
    configFile: false,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
    plugins: [
      {
        name: 'authority-window-regression',
        configureServer(vite) {
          vite.middlewares.use((request, response, next) => {
            if (request.url === '/') {
              response.setHeader('content-type', 'text/html');
              response.end('<div id="root"></div><script type="module" src="/probe.js"></script>');
            } else if (request.url === '/api/boards') {
              release(response);
            } else if (request.url === '/api/session/activity') {
              readyAt = Date.now() + 1000;
              response.statusCode = 503;
              response.setHeader('X-Retry-After', '1');
              response.end('Unavailable');
            } else if (request.url === '/api/session/lifecycle') {
              response.statusCode = Date.now() >= readyAt ? 200 : 503;
              response.setHeader('content-type', 'application/json');
              response.end(JSON.stringify({ authenticated: response.statusCode === 200 }));
            } else next();
          });
        },
        resolveId(id) {
          if (id === '/probe.js') return '\0authority-probe';
        },
        load(id) {
          if (id === '\0authority-probe') return fixture;
        },
      },
    ],
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    await installAuthorityPacing(context);
    const page = await context.newPage();
    await page.goto(server.resolvedUrls.local[0]);
    await page.getByText('ready:0', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const response = await responseReady;
    const quiet = authorityWindow(browser, 600);
    await page.waitForFunction(() => window.__lifeVerificationIntervals.paused);
    response.setHeader('content-type', 'application/json');
    response.end('{}');
    await page.getByText('saved:0', { exact: true }).waitFor();
    await quiet;
    await page.getByRole('button', { name: 'Outage', exact: true }).click();
    await page.getByText('unavailable:0', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Increment', exact: true }).click();
    await page.getByText('unavailable:1', { exact: true }).waitFor();
    const unavailable = authorityDiagnostics(browser).requests.find(
      (entry) => entry.path === '/api/session/activity',
    );
    assert.equal(unavailable.retryAfterSeconds, 1);
    await authorityWindow(browser, unavailable.retryAfterSeconds * 1000 + 100);
    await page.getByRole('button', { name: 'Recover', exact: true }).click();
    await page.getByText('saved:1', { exact: true }).waitFor();
    assert.equal(await page.getByRole('textbox').inputValue(), 'unsaved colored grid');
    assert.ok(
      (await page.evaluate(() => window.events)).some(
        (entry) => entry[0] === 'dispatch-unavailable',
      ),
    );
    const diagnostics = authorityDiagnostics(browser);
    const recovery = diagnostics.requests.find((entry) => entry.path === '/api/session/lifecycle');
    assert.equal(recovery.status, 200);
    assert.ok(recovery.timeMs - unavailable.timeMs >= 1000);
    assert.equal(
      diagnostics.endpoints.find((entry) => entry.endpoint.endsWith('/api/session/lifecycle'))
        .count,
      1,
    );
  } finally {
    await browser?.close();
    await server.close();
  }
});
