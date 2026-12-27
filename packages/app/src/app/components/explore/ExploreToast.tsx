import { Link } from 'react-router-dom';
import { Toast } from '@wintermuted/ui-react';
import { useTranslation } from 'react-i18next';
import { MessageText } from '../../../i18n/MessageText';
import type { ExploreActions } from './useExploreActions';
/**
 * Shows the Explore action toast, with a link to the profile favorites after
 * the user favorites a pattern.
 */
export function ExploreToast({
  toastOpen,
  toastMessage,
  showFavoritesToastLink,
  closeToast,
}: Pick<
  ExploreActions,
  'toastOpen' | 'toastMessage' | 'showFavoritesToastLink' | 'closeToast'
>): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <Toast
      open={toastOpen}
      message={toastMessage ? <MessageText message={toastMessage} /> : ''}
      onDismiss={closeToast}
      dismissLabel={t('dialogs.dismiss')}
      action={
        showFavoritesToastLink ? (
          <Link className="explore-toast-link" to="/profile#favorites" onClick={closeToast}>
            {t('explore.viewFavorites')}
          </Link>
        ) : null
      }
    />
  );
}
