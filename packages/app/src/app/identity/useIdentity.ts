import { createContext, useContext } from 'react';
import { identityEnabled, type IdentitySession } from './session';

/**
 * The hosted sign-in state.
 *
 * - `disabled`: hosted identity is off.
 * - `loading`: the session is being checked.
 * - `anonymous`: no one is signed in.
 * - `authenticated`: a user is signed in.
 * - `unavailable`: the session service couldn't be reached.
 */
type IdentityStatus = 'disabled' | 'loading' | 'anonymous' | 'authenticated' | 'unavailable';
/** The hosted sign-in state and the last session read. */
export interface IdentityState {
  /** The sign-in state. */
  status: IdentityStatus;
  /** The last session read. Unset before the first read or after a failure. */
  session?: IdentitySession;
  /** Whether sign-in or sign-out is in progress. */
  pending: boolean;
  /** Whether the last session read or sign-in flow failed. */
  failed: boolean;
}
/** The value of {@link IdentityContext}: the identity state and its actions. */
interface IdentityContextValue extends IdentityState {
  /** Reads the session again. */
  refresh: () => Promise<void>;
  /** Starts signing in or out, which leaves the page on success. */
  start: (action: 'login' | 'logout') => Promise<void>;
  /** Whether the session expires within a minute. */
  warning: boolean;
  /** Extends the session, if the page is visible and focused. */
  staySignedIn: () => Promise<void>;
  /** Whether a {@link IdentityContextValue.staySignedIn} call is running. */
  continuing: boolean;
}
/** The identity state before the first session read. */
export const initialIdentityState: IdentityState = {
  status: identityEnabled ? 'loading' : 'disabled',
  pending: false,
  failed: false,
};
/**
 * The hosted identity context. Without an {@link IdentityProvider}, it holds
 * the initial state and actions that do nothing.
 */
export const IdentityContext = createContext<IdentityContextValue>({
  ...initialIdentityState,
  refresh: async (): Promise<void> => {},
  start: async (): Promise<void> => {},
  warning: false,
  continuing: false,
  staySignedIn: async (): Promise<void> => {},
});

/** Returns the hosted identity state and actions from the nearest provider. */
export function useIdentity(): IdentityContextValue {
  return useContext(IdentityContext);
}
