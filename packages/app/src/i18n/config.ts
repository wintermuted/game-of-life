import {
  addPseudoLocales,
  installPseudoFormats,
  setupI18n,
  syncDocumentLanguage,
} from '@game-of-life/i18n';
import en from './locales/en';
import es from './locales/es';
import { en as controlsEn, es as controlsEs } from './locales/uiControls';

const resources = {
  en: { translation: en, uiControls: controlsEn },
  es: { translation: es, uiControls: controlsEs },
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

// Before anything formats a value, so dates and numbers in the pseudo-locales look unlike en-US.
if (import.meta.env.MODE !== 'production') installPseudoFormats();

/**
 * The app's i18next instance, set up with English and Spanish translations. It picks the
 * language from `?lng=`, then the saved choice, then the browser, and keeps `<html lang>` and
 * `dir` in step with it. Development and test builds also get the `en-XA` and `en-Arab`
 * pseudo-locales, which `?lng=` selects to check for hard-coded text and mirrored layout. They
 * format dates and numbers in their own way, such as `20.12.2026`, and `1’234.5` in `en-XA` or
 * `1 234.5`, grouped with a narrow no-break space, in `en-Arab`, so a value hard-coded to
 * `en-US` stands out.
 */
const i18n = setupI18n({
  resources:
    import.meta.env.MODE === 'production'
      ? resources
      : addPseudoLocales(resources, 'en', { skip: isKeyboardKey }),
});

syncDocumentLanguage(i18n);

export default i18n;
