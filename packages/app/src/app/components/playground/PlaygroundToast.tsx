import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Toast } from '@wintermuted/ui-react';
import type * as React from 'react';
import { MessageText } from '../../../i18n/MessageText';
import type { BoardNotifications } from './useBoardNotifications';
import type { BoardPresentation } from './useBoardPresentation';

/**
 * Shows the playground's notification toast and, while one is active, the
 * floating help text for simulation settings.
 */
export function PlaygroundToast(props: {
  notifications: Pick<
    BoardNotifications,
    'snackbarOpen' | 'snackbarMessage' | 'handleSnackbarClose'
  >;
  presentation: Pick<BoardPresentation, 'settingsHoverPopover'>;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { snackbarOpen, snackbarMessage, handleSnackbarClose } = props.notifications;
  const { settingsHoverPopover } = props.presentation;
  return (
    <>
      <Toast
        open={snackbarOpen}
        message={snackbarMessage ? <MessageText message={snackbarMessage} /> : ''}
        onDismiss={handleSnackbarClose}
        dismissLabel={t('dialogs.dismiss')}
      />
      {settingsHoverPopover
        ? createPortal(
            <span
              className="rules-popover-floating"
              role="tooltip"
              style={{
                left: `${settingsHoverPopover.left}px`,
                top: `${settingsHoverPopover.top}px`,
              }}
            >
              {settingsHoverPopover.text}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}
