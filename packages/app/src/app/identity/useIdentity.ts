import { createContext, useContext } from 'react';
import { localIdentityEnabled, type IdentitySession } from './session';

type IdentityStatus = 'disabled' | 'loading' | 'anonymous' | 'authenticated' | 'unavailable';
export interface IdentityState {
  status: IdentityStatus;
  session?: IdentitySession;
  pending: boolean;
  failed: boolean;
}
interface IdentityContextValue extends IdentityState {
  refresh: () => Promise<void>;
  start: (action: 'login' | 'logout') => Promise<void>;
  warning: boolean;
  staySignedIn: () => Promise<void>;
  continuing: boolean;
}
export const initialIdentityState: IdentityState = {
  status: localIdentityEnabled ? 'loading' : 'disabled',
  pending: false,
  failed: false,
};
export const IdentityContext = createContext<IdentityContextValue>({
  ...initialIdentityState,
  refresh: async (): Promise<void> => {},
  start: async (): Promise<void> => {},
  warning: false,
  continuing: false,
  staySignedIn: async (): Promise<void> => {},
});

export function useIdentity(): IdentityContextValue {
  return useContext(IdentityContext);
}
