import assert from 'node:assert/strict';
import { test } from 'node:test';
import { negotiateLanguage } from './language.js';

const supported = ['en', 'es'];

test('picks the supported language the header prefers most', (): void => {
  assert.equal(negotiateLanguage('es-MX,es;q=0.9,en;q=0.8', supported), 'es');
  assert.equal(negotiateLanguage('fr-FR, en;q=0.5, es;q=0.7', supported), 'es');
  assert.equal(negotiateLanguage('EN-gb', supported), 'en');
  assert.equal(negotiateLanguage('es, en', supported), 'es');
});

test('skips q=0 entries and wildcards, and matches nothing it does not support', (): void => {
  assert.equal(negotiateLanguage('es;q=0, en;q=0.1', supported), 'en');
  assert.equal(negotiateLanguage('*', supported), undefined);
  assert.equal(negotiateLanguage('fr, de;q=0.5', supported), undefined);
  assert.equal(negotiateLanguage('', supported), undefined);
  assert.equal(negotiateLanguage(undefined, supported), undefined);
});
