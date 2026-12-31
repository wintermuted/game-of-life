import { createElement, type KeyboardEvent } from 'react';
import { defineAppSwitcher } from '@wintermuted/ui-app-switcher';
import { useTranslation } from 'react-i18next';

defineAppSwitcher();

/** Shows a grid-icon button that opens a popup of links to the other jnyeholt.io apps. */
function AppSwitcher(): React.JSX.Element {
  const { t } = useTranslation();

  // Shadow DOM retargeting hides the focused button or link from page-level shortcut handlers.
  return createElement('wm-app-switcher', {
    label: t('footer.apps'),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => event.stopPropagation(),
  });
}

export default AppSwitcher;
