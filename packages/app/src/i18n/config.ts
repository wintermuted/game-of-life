import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import en from './locales/en';
import es from './locales/es';
import { en as controlsEn, es as controlsEs } from './locales/uiControls';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en, uiControls: controlsEn },
      es: { translation: es, uiControls: controlsEs },
    },
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });

/**
 * The app's i18next instance, set up with English and Spanish translations
 * and browser language detection. Falls back to English.
 */
export default i18n;
