import { NavLink } from 'react-router-dom';
import { CircleUserRound, ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { useDetailsMenu } from '@game-of-life/ui';
import { useIdentity } from '../identity/useIdentity';

/** A link in the user menu. */
interface MenuItem {
  /** The route the link opens. */
  path: string;
  /** The translation key of the link text. */
  label: ParseKeys;
}

/**
 * Shows the header user menu with links to account, boards, profile, settings
 * and sign-out pages, depending on the hosted identity status.
 */
export default function AccountMenu(): React.JSX.Element {
  const { t } = useTranslation();
  const { status, session } = useIdentity();
  const menu = useDetailsMenu();
  const username = status === 'authenticated' ? session?.username : undefined;
  const menuLabel = t('nav.userMenu');
  const accountItems: MenuItem[] = [
    { path: '/account', label: 'account.title' },
    { path: '/account/boards', label: 'myBoards.title' },
  ];
  const signOutItems: MenuItem[] = [{ path: '/sign-out', label: 'nav.signOut' }];
  const items: MenuItem[] = [
    ...(status === 'disabled' ? [] : accountItems),
    { path: '/profile', label: status === 'disabled' ? 'nav.profile' : 'account.localProfile' },
    { path: '/settings', label: 'nav.settings' },
    ...(status === 'disabled' || status === 'authenticated' ? signOutItems : []),
  ];
  return (
    <details className="header-user-menu" {...menu}>
      <summary
        className="header-user-menu-trigger"
        aria-label={username ?? menuLabel}
        title={username ?? menuLabel}
      >
        <CircleUserRound size={16} aria-hidden="true" />
        <span>{username ?? t(status === 'disabled' ? 'nav.user' : `account.nav.${status}`)}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </summary>
      <div className="header-user-menu-panel" role="menu" aria-label={menuLabel}>
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end
            className="header-user-menu-item"
            role="menuitem"
            onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}
          >
            {t(item.label)}
          </NavLink>
        ))}
      </div>
    </details>
  );
}
