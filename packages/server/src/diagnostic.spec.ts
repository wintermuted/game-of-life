import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { diagnosticLanguage, diagnosticPage, sendDiagnosticPage } from './diagnostic.js';

test('the diagnostic page is in the language the request prefers, or English', (): void => {
  assert.equal(diagnosticLanguage('es-ES,es;q=0.9,en;q=0.8'), 'es');
  assert.equal(diagnosticLanguage('en-US,en;q=0.9'), 'en');
  assert.equal(diagnosticLanguage('fr-FR'), 'en');
  assert.equal(diagnosticLanguage(undefined), 'en');
});

test('the sent page follows each request and says it varies by Accept-Language', async (): Promise<void> => {
  const server = createServer((request, response): void => {
    sendDiagnosticPage(request, response, { app: 'app-a', csrf: 'token' });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
  try {
    for (const [acceptLanguage, lang] of [
      ['es-MX,es;q=0.9', 'es'],
      ['en-GB', 'en'],
      ['fr', 'en'],
    ]) {
      const response = await fetch(`${origin}/diagnostic`, {
        headers: { 'Accept-Language': acceptLanguage },
      });
      assert.equal(response.headers.get('vary'), 'Accept-Language');
      assert.equal(response.headers.get('referrer-policy'), 'strict-origin');
      assert.match(await response.text(), new RegExp(`^<!doctype html><html lang="${lang}" `));
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('the Spanish page sets its lang and dir and translates its text', (): void => {
  const page = diagnosticPage({ language: 'es', app: 'app-a', csrf: 'token' });
  assert.match(page, /^<!doctype html><html lang="es" dir="ltr">/);
  assert.match(page, /<title>BFF de Game of Life app-a<\/title>/);
  assert.match(page, /<p>No hay sesión de la aplicación\.<\/p>/);
  assert.match(page, /action="\/login"/);
  assert.match(page, /<button>Iniciar sesión con Player Character<\/button>/);
});

test('the English page keeps its text and escapes values', (): void => {
  const page = diagnosticPage({
    language: 'en',
    app: 'app-b',
    userId: '<user>',
    csrf: '"token"',
    note: 'loggedOut',
  });
  assert.match(page, /^<!doctype html><html lang="en" dir="ltr">/);
  assert.match(
    page,
    /<p role="status">The identity provider ended this browser session\. Other devices remain signed in\.<\/p>/,
  );
  assert.match(page, /<p>App identity: &#60;user&#62;<\/p>/);
  assert.match(page, /value="&#34;token&#34;"/);
  assert.match(page, /action="\/logout"/);
  assert.match(page, /<button>Sign out of this browser session<\/button>/);
});
