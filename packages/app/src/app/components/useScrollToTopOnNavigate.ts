import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Scrolls the document to the top when a link or redirect opens another page, so the new page
 * starts at its heading. Leaves Back and Forward to the browser, which restores where the reader
 * was, and ignores changes to only the query string, which pages use for their own state.
 */
export function useScrollToTopOnNavigate(): void {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const previousPathname = useRef(pathname);
  useLayoutEffect(() => {
    if (pathname === previousPathname.current) return;
    previousPathname.current = pathname;
    if (navigationType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, navigationType]);
}
