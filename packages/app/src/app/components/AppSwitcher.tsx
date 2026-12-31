import type { DetailedHTMLProps, HTMLAttributes } from 'react';
import { defineAppSwitcher } from '@wintermuted/ui-app-switcher';
import { useTranslation } from 'react-i18next';
import './AppSwitcher.css';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'wm-app-switcher': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        label: string;
      };
    }
  }
}

defineAppSwitcher();

/** Shows a button that opens a list of links to the other jnyeholt.io apps. */
function AppSwitcher(): React.JSX.Element {
  const { t } = useTranslation();

  // The board's shortcuts skip focused buttons, but see the element rather than the button in its
  // shadow root, so Space would run the simulation instead of opening the list.
  return (
    <wm-app-switcher label={t('footer.apps')} onKeyDown={(event) => event.stopPropagation()} />
  );
}

export default AppSwitcher;
