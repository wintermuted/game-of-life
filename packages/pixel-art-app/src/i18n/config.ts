import { addPseudoLocales, setupI18n, syncDocumentLanguage } from '@game-of-life/i18n';
import en from './locales/en';
import es from './locales/es';

const resources = {
  en: { translation: en },
  es: { translation: es },
};

/**
 * Whether a message key holds a keyboard key name, which stays as typed in every language.
 *
 * @param key - The dotted key path within a catalog.
 * @returns `true` when the message shouldn't be pseudo-localized.
 */
function isKeyboardKey(key: string): boolean {
  return key.endsWith('Hotkey');
}

/**
 * The Pixel Art Builder's i18next instance, set up with English and Spanish translations. It
 * picks the language from `?lng=`, then the saved choice, then the browser, and keeps
 * `<html lang>` and `dir` in step with it. Development and test builds also get the `en-XA` and
 * `en-Arab` pseudo-locales, which `?lng=` selects to check for hard-coded text and mirrored
 * layout.
 */
const i18n = setupI18n({
  resources:
    import.meta.env.MODE === 'production'
      ? resources
      : addPseudoLocales(resources, 'en', { skip: isKeyboardKey }),
});

syncDocumentLanguage(i18n);

/** Keeps the page title in the active language, since the HTML can only hold one. */
function syncTitle(): void {
  document.title = i18n.t('app.title');
}

syncTitle();
i18n.on('languageChanged', syncTitle);

export default i18n;
