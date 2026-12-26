import { useEffect } from 'react';
import { matchRoutes } from 'react-router-dom';
import type { ParseKeys, TFunction } from 'i18next';

/** The heading of each page that has a fixed title, by route path. */
const PAGE_HEADINGS: Record<string, ParseKeys> = {
  '/play/select': 'playStart.title',
  '/explore': 'explore.title',
  '/about': 'about.title',
  '/profile': 'profile.title',
  '/settings': 'settings.title',
  '/account': 'account.title',
  '/account/boards': 'myBoards.title',
  '/sign-out': 'signOut.title',
};

const ROUTES = ['/', '/play', ...Object.keys(PAGE_HEADINGS)].map((path) => ({ path }));

/**
 * Returns the document title for a route in the active language: the page's heading, then the
 * app's name, such as "Settings | Game of Life".
 *
 * @param pathname - The route's path, without the app's base path.
 * @param t - The translation function for the active language.
 * @returns The app's own title on Home, "Page not found | Game of Life" on a path the app has no
 * page for, and `undefined` on Play, which names its board in its own title.
 */
export function routeTitle(pathname: string, t: TFunction): string | undefined {
  const path = matchRoutes(ROUTES, pathname)?.[0]?.route.path;
  if (path === '/play') return undefined;
  if (path === '/') return t('app.documentTitle');
  const heading = path === undefined ? undefined : PAGE_HEADINGS[path];
  return heading ? t('app.pageTitle', { page: t(heading) }) : t('app.notFoundTitle');
}

/**
 * Sets the document title, and sets it again whenever it changes, such as after a language
 * change. Leaves the title alone while it's `undefined`.
 */
export function usePageTitle(title: string | undefined): void {
  useEffect(() => {
    if (title !== undefined) document.title = title;
  }, [title]);
}
