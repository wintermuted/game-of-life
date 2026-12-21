import { createInstance } from 'i18next';
import { describe, expect, test } from 'vitest';
import { syncDocumentTitle } from './documentTitle';

const resources = {
  en: { translation: { title: 'Game' } },
  es: { translation: { title: 'Juego' } },
};

describe('syncDocumentTitle', () => {
  test('sets the title now and when the language changes, until stopped', async () => {
    const i18n = createInstance();
    await i18n.init({ resources, lng: 'en' });
    const target = document.implementation.createHTMLDocument('Static');
    const stop = syncDocumentTitle(i18n, 'title', target);
    expect(target.title).toBe('Game');

    await i18n.changeLanguage('es');
    expect(target.title).toBe('Juego');

    stop();
    await i18n.changeLanguage('en');
    expect(target.title).toBe('Juego');
  });
});
