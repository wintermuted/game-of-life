import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { localIdentityEnabled, readSession, startIdentityFlow } from './session';
import { IdentityContext, initialIdentityState, type IdentityState } from './useIdentity';

export function IdentityProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [state, setState] = useState<IdentityState>(initialIdentityState);
  const request = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const refresh = useCallback(async (): Promise<void> => {
    if (!localIdentityEnabled || busy.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const session = await readSession(controller.signal);
      if (!controller.signal.aborted)
        setState({
          status: session.authenticated ? 'authenticated' : 'anonymous',
          session,
          pending: false,
          failed: false,
        });
    } catch {
      if (!controller.signal.aborted)
        setState({ status: 'unavailable', pending: false, failed: true });
    }
  }, []);
  const start = useCallback(
    async (action: 'login' | 'logout'): Promise<void> => {
      if (!localIdentityEnabled || busy.current) return;
      busy.current = true;
      request.current?.abort();
      setState((current) => ({ ...current, pending: true, failed: false }));
      try {
        await startIdentityFlow(action);
      } catch {
        busy.current = false;
        await refresh();
        setState((current) => ({ ...current, pending: false, failed: true }));
      }
    },
    [refresh],
  );
  useEffect((): (() => void) => {
    void refresh();
    const onFocus = (): void => {
      void refresh();
    };
    const onVisible = (): void => {
      if (!document.hidden) void refresh();
    };
    const onPageShow = (event: PageTransitionEvent): void => {
      if (!event.persisted) return;
      busy.current = false;
      setState({
        status: localIdentityEnabled ? 'loading' : 'disabled',
        pending: false,
        failed: false,
      });
      void refresh();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisible);
    return (): void => {
      request.current?.abort();
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);
  return (
    <IdentityContext.Provider value={{ ...state, refresh, start }}>
      {children}
    </IdentityContext.Provider>
  );
}
