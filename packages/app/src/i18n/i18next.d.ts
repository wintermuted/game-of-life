import type en from './locales/en';
import type { en as uiControls } from './locales/uiControls';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: {
      translation: typeof en;
      uiControls: typeof uiControls;
    };
  }
}
