import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { identityEnabled, readSession, startIdentityFlow } from './session';
import { IdentityContext, initialIdentityState, type IdentityState } from './useIdentity';

/**
 * Provides the hosted identity state to its children, and keeps it current by
 * checking the session on mount, focus, visibility changes and every 30
 * seconds. Signed-in user activity extends the session at most every 30
 * seconds, and the expiry warning turns on in the last minute.
 */
export function IdentityProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [state, setState] = useState<IdentityState>(initialIdentityState);
  const request = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const flight = useRef<Promise<void> | null>(null);
  const current = useRef(state);
  current.current = state;
  const deadline = useRef<number | null>(null);
  const [warning, setWarning] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const continueBusy = useRef(false);
  const check = useCallback(async (intent?: 'activity' | 'continue'): Promise<void> => {
    if (!identityEnabled || busy.current) return;
    while (flight.current && !request.current?.signal.aborted) {
      if (!intent) return flight.current;
      await flight.current;
    }
    if (busy.current) return;
    if (
      intent &&
      (document.hidden ||
        !document.hasFocus() ||
        (intent === 'activity' &&
          (deadline.current === null || deadline.current - Date.now() <= 60000)))
    )
      return;
    const csrf = current.current.session?.csrf;
    if (intent && (!csrf || current.current.status !== 'authenticated')) return;
    const controller = new AbortController();
    request.current = controller;
    const started = Date.now();
    const operation = (async (): Promise<void> => {
      try {
        const session = await readSession(
          controller.signal,
          intent && csrf ? { intent, csrf } : { intent: 'read' },
        );
        if (!controller.signal.aborted) {
          deadline.current = session.idle
            ? started + session.idle.expiresAt - session.idle.serverNow
            : null;
          setWarning(Boolean(session.idle?.warning));
          const next: IdentityState = {
            status: session.authenticated ? 'authenticated' : 'anonymous',
            session,
            pending: false,
            failed: false,
          };
          current.current = next;
          setState(next);
        }
      } catch {
        if (!controller.signal.aborted) {
          deadline.current = null;
          setWarning(false);
          const next: IdentityState = { status: 'unavailable', pending: false, failed: true };
          current.current = next;
          setState(next);
        }
      }
    })();
    flight.current = operation;
    try {
      await operation;
    } finally {
      if (flight.current === operation) flight.current = null;
    }
  }, []);
  const refresh = useCallback((): Promise<void> => check(), [check]);
  const staySignedIn = useCallback(async (): Promise<void> => {
    if (continueBusy.current || document.hidden || !document.hasFocus()) return;
    continueBusy.current = true;
    setContinuing(true);
    try {
      await check('continue');
    } finally {
      continueBusy.current = false;
      setContinuing(false);
    }
  }, [check]);
  const start = useCallback(
    async (action: 'login' | 'logout'): Promise<void> => {
      if (!identityEnabled || busy.current) return;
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
        status: identityEnabled ? 'loading' : 'disabled',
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
  useEffect((): (() => void) | undefined => {
    if (!identityEnabled) return;
    let lastActivity = -Infinity;
    const onActivity = (event: Event): void => {
      if (
        !event.isTrusted ||
        document.hidden ||
        !document.hasFocus() ||
        current.current.status !== 'authenticated' ||
        deadline.current === null ||
        deadline.current - Date.now() <= 60000 ||
        Date.now() - lastActivity < 30000
      )
        return;
      lastActivity = Date.now();
      void check('activity');
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    for (const event of events) document.addEventListener(event, onActivity, { passive: true });
    const timer = window.setInterval((): void => {
      if (deadline.current !== null) {
        const remaining = deadline.current - Date.now();
        setWarning(remaining > 0 && remaining <= 60000);
        if (remaining <= 0) {
          deadline.current = null;
          setState((value) => ({ ...value, status: 'loading' }));
          void refresh();
        }
      }
    }, 1000);
    const poll = window.setInterval((): void => {
      if (!document.hidden && current.current.status !== 'anonymous') void refresh();
    }, 30000);
    return (): void => {
      for (const event of events) document.removeEventListener(event, onActivity);
      window.clearInterval(timer);
      window.clearInterval(poll);
    };
  }, [check, refresh]);
  return (
    <IdentityContext.Provider
      value={{ ...state, refresh, start, warning, staySignedIn, continuing }}
    >
      {children}
    </IdentityContext.Provider>
  );
}
