import { useTranslation } from 'react-i18next';
import { LANGUAGE_OPTIONS } from '@game-of-life/i18n';
import { LanguageSelector } from '@wintermuted/ui-react';

/** Lets the user switch the editor between English and Spanish. */
export default function LanguageSelect(): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const active = i18n.resolvedLanguage ?? i18n.language;
  return (
    // Language names are endonyms, so browser translation must leave them alone.
    <span translate="no" style={{ display: 'contents' }}>
      <LanguageSelector
        options={LANGUAGE_OPTIONS}
        value={LANGUAGE_OPTIONS.some(({ value }) => value === active) ? active : 'en'}
        onChange={(value) => {
          void i18n.changeLanguage(value);
        }}
        label={t('language.change')}
      />
    </span>
  );
}
