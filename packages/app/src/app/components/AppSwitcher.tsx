import type { DetailedHTMLProps, HTMLAttributes } from 'react';
import { defineAppSwitcher } from '@wintermuted/ui-app-switcher';
import { useTranslation } from 'react-i18next';
import './AppSwitcher.css';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'wm-app-switcher': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        label: string;
        'close-label': string;
      };
    }
  }
}

defineAppSwitcher();

/** Shows a button that opens a drawer of links to the other jnyeholt.io apps. */
function AppSwitcher(): React.JSX.Element {
  const { t } = useTranslation();

  // Shadow DOM retargeting hides the focused button or link from page-level shortcut handlers.
  return (
    <wm-app-switcher
      label={t('footer.apps')}
      close-label={t('dialogs.close')}
      onKeyDown={(event) => event.stopPropagation()}
    />
  );
}

export default AppSwitcher;
