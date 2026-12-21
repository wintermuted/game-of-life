/** A language the apps offer, with its name written in that language. */
export interface LanguageOption {
  /** The language code that `i18n.changeLanguage` takes. */
  value: string;
  /** The language's own name, such as `Español`, which isn't translated. */
  label: string;
}

/** The languages both apps offer in their language selectors. */
export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
];
