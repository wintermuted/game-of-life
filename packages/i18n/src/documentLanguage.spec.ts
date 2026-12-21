import { createInstance } from 'i18next';
import { describe, expect, test } from 'vitest';
import { syncDocumentLanguage } from './documentLanguage';

const resources = {
  en: { translation: {} },
  ar: { translation: {} },
};

describe('syncDocumentLanguage', () => {
  test('sets lang and dir now and when the language changes', async () => {
    const i18n = createInstance();
    await i18n.init({ resources, lng: 'en' });
    const root = document.createElement('html');
    const stop = syncDocumentLanguage(i18n, root);
    expect(root.lang).toBe('en');
    expect(root.dir).toBe('ltr');

    await i18n.changeLanguage('ar');
    expect(root.lang).toBe('ar');
    expect(root.dir).toBe('rtl');

    stop();
    await i18n.changeLanguage('en');
    expect(root.lang).toBe('ar');
  });
});
