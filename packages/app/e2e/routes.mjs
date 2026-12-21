// Every page of the app that is reachable without signing in, relative to the Vite base
// path. The static build has no sign-in, so the account routes show their signed-out state.
// The accessibility check (a11y.e2e.mjs) and the pseudo-locale check (pseudo-locale.e2e.ts)
// both run over this list, so add a new page here.
export const PAGES = [
  { name: 'landing', route: '' },
  { name: 'play start', route: 'play/select' },
  { name: 'play board', route: 'play' },
  { name: 'play board in edit mode', route: 'play?mode=edit' },
  { name: 'explore', route: 'explore' },
  { name: 'about', route: 'about' },
  { name: 'profile', route: 'profile' },
  { name: 'settings', route: 'settings' },
  { name: 'account', route: 'account' },
  { name: 'my boards', route: 'account/boards' },
  { name: 'sign out', route: 'sign-out' },
];
