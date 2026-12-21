import { useTranslation } from 'react-i18next';
import { LANGUAGE_OPTIONS } from '@game-of-life/i18n';
import { LanguageSelector } from '@wintermuted/ui-react';
import type { ReactElement } from 'react';

const languages = LANGUAGE_OPTIONS;

/** Props for {@link LanguageSwitcher}. */
interface LanguageSwitcherProps {
  /**
   * Class names for the selector. When omitted, the native select gets the
   * docs top bar classes and the drop-up menu gets none.
   */
  className?: string;
  /**
   * Whether to show a drop-up menu instead of a native select. Defaults to
   * `false`.
   */
  dropUp?: boolean;
}

/**
 * Lets the user switch the interface language between English and Spanish.
 *
 * Changes the language through i18next.
 */
function LanguageSwitcher({ className, dropUp = false }: LanguageSwitcherProps): ReactElement {
  const { t, i18n } = useTranslation();
  const activeLanguage = i18n.resolvedLanguage ?? i18n.language;
  return (
    // Language names are endonyms, so browser translation must leave them alone.
    <span translate="no" style={{ display: 'contents' }}>
      <LanguageSelector
        options={languages}
        value={
          languages.some((language) => language.value === activeLanguage) ? activeLanguage : 'en'
        }
        onChange={(value) => {
          void i18n.changeLanguage(value);
        }}
        label={t('nav.changeLanguage')}
        variant={dropUp ? 'dropup' : 'native'}
        className={className || (dropUp ? '' : 'docs-topbar-version docs-topbar-language')}
      />
    </span>
  );
}

export default LanguageSwitcher;
