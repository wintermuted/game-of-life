import { createInstance } from 'i18next';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY } from './languageChoice';
import { setupI18n } from './setupI18n';

const resources = {
  en: { translation: { hello: 'Hello' } },
  es: { translation: { hello: 'Hola' } },
};

function browserLanguages(languages: string[]): void {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(languages);
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue(languages[0] ?? 'en');
}

function start(): ReturnType<typeof setupI18n> {
  return setupI18n({ resources }, createInstance());
}

describe('setupI18n', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    browserLanguages(['en-US']);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('uses English when nothing says otherwise', () => {
    expect(start().resolvedLanguage).toBe('en');
  });

  test('matches a regional browser language to the supported language', () => {
    browserLanguages(['es-MX', 'en-US']);
    const i18n = start();
    expect(i18n.resolvedLanguage).toBe('es');
    expect(i18n.t('hello')).toBe('Hola');
  });

  test('prefers the saved choice over the browser language', () => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es');
    expect(start().resolvedLanguage).toBe('es');
  });

  test('prefers ?lng= over the saved choice and the browser language', () => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    browserLanguages(['en-US']);
    window.history.replaceState({}, '', '/?lng=es');
    expect(start().resolvedLanguage).toBe('es');
  });

  test('ignores an unsupported ?lng= value', () => {
    window.history.replaceState({}, '', '/?lng=fr');
    expect(start().resolvedLanguage).toBe('en');
  });

  test('does not save a language it detected, even from ?lng=', () => {
    window.history.replaceState({}, '', '/?lng=es');
    start();
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  test('saves the language the reader changes to', async () => {
    const i18n = start();
    await i18n.changeLanguage('es');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es');
  });
});
