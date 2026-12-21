import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldGroup, Select, useTheme } from '@wintermuted/ui-react';

const THEMES = ['system', 'light', 'dark'] as const;

/**
 * Lets the user choose the system, light or dark theme.
 *
 * This replaces the shared `ThemeSelect`, whose option names are fixed English text.
 */
export default function ThemeSelect(): React.JSX.Element {
  const { t } = useTranslation();
  const { preference, setPreference } = useTheme();
  const id = useId();
  return (
    <FieldGroup label={t('view.theme')} htmlFor={id}>
      <Select
        id={id}
        value={preference}
        onChange={(event) => {
          const next = THEMES.find((theme) => theme === event.target.value);
          if (next) setPreference(next);
        }}
      >
        {THEMES.map((theme) => (
          <option key={theme} value={theme}>
            {t(`view.themes.${theme}`)}
          </option>
        ))}
      </Select>
    </FieldGroup>
  );
}
