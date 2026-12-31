import { Buffer } from 'node:buffer';

// An empty board in the editor. The default board is a system pattern, which can't be
// edited, so `play?mode=edit` stays in play mode.
const EDITOR = 'play?pattern=e30%3D&mode=edit';

// Every page of the app that is reachable without signing in, relative to the Vite base
// path. The static build has no sign-in, so the account routes show their signed-out state.
// The accessibility check (a11y.e2e.mjs) and the pseudo-locale check (pseudo-locale.e2e.ts)
// both run over this list, so add a new page here.
export const PAGES = [
  { name: 'landing', route: '' },
  { name: 'play start', route: 'play/select' },
  { name: 'play board', route: 'play' },
  { name: 'play board in edit mode', route: EDITOR },
  { name: 'explore', route: 'explore' },
  { name: 'about', route: 'about' },
  { name: 'profile', route: 'profile' },
  { name: 'settings', route: 'settings' },
  { name: 'account', route: 'account' },
  { name: 'my boards', route: 'account/boards' },
  { name: 'sign out', route: 'sign-out' },
  { name: 'not found', route: 'no-such-page' },
];

// The screens that both checks open each of STATES on: a desktop window and a phone.
export const SCREENS = [
  { name: 'desktop', options: { viewport: { width: 1280, height: 720 } } },
  {
    name: 'phone',
    options: {
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 2.625,
      isMobile: true,
      hasTouch: true,
    },
  },
];

// Opens the first `<details>` menu with the class by clicking its summary.
async function openMenu(page, className) {
  await page.locator(`details.${className} > summary`).first().click();
  await page.locator(`details.${className}[open]`).first().waitFor();
}

// Waits until a modal dialog shows.
function dialogShows(page) {
  return page.getByRole('dialog').waitFor();
}

// A toast hides itself after about three seconds, sooner than a check may finish, so the page
// drops timers of three seconds or more. Playwright's clock can't pause instead, because axe
// waits for timers of its own.
function keepToastsOpen(page) {
  return page.evaluate(() => {
    const setTimeout = window.setTimeout;
    window.setTimeout = (handler, delay, ...args) =>
      delay >= 3000 ? 0 : setTimeout(handler, delay, ...args);
  });
}

// Chooses a backup file in Settings' restore file picker. `fields` replaces the backup's
// top-level fields, such as `app` for another app's backup.
function chooseBackupFile(page, fields = {}) {
  const backup = {
    app: 'game-of-life',
    schemaVersion: 1,
    exportedAt: '2026-12-20T12:00:00.000Z',
    data: {
      'gol.storage.mode': 'local',
      'gol.storage.savedBoards': [{ hash: 'e30=', title: 'Glider', updatedAt: 1 }],
      themeMode: 'dark',
    },
    ...fields,
  };
  return page.locator('.settings-backup-actions input[type="file"]').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
}

// What people open on the pages after they load: a tab, menus, dialogs and toasts. Both
// checks open each one on every screen in SCREENS, so add a new menu, dialog or panel here.
// `open` finds controls by class, role and keyboard shortcut, never by their names, so it
// works in the pseudo-locales too, and returns once the state shows.
export const STATES = [
  {
    name: 'app switcher',
    route: '',
    // The built-in list, so the check doesn't depend on jnyeholt.io.
    open: async (page) => {
      await page.route('https://jnyeholt.io/apps.json', (route) => route.abort());
      await page.locator('wm-app-switcher button[part="button"]').click();
      await page.locator('wm-app-switcher nav').waitFor({ state: 'visible' });
    },
  },
  {
    name: 'patterns tab',
    route: 'play',
    open: async (page) => {
      await page.locator('.playground-tabs [role="tab"][id$="-tab-patterns"]').click();
      await page.locator('.playground-tabs [role="tabpanel"][id$="-panel-patterns"]').waitFor();
    },
  },
  {
    name: 'stamp menu',
    route: EDITOR,
    open: (page) => openMenu(page, 'grid-controls-stamp-menu'),
  },
  {
    name: 'stamp category filter',
    route: EDITOR,
    open: async (page) => {
      await openMenu(page, 'grid-controls-stamp-menu');
      await openMenu(page, 'grid-controls-stamp-category-filter');
    },
  },
  {
    name: 'draw color picker',
    route: EDITOR,
    open: (page) => openMenu(page, 'wm-color-picker'),
  },
  {
    name: 'keyboard shortcuts dialog',
    route: 'play',
    open: async (page) => {
      await page.locator('.site-footer-shortcuts-btn').click();
      await dialogShows(page);
    },
  },
  {
    name: 'insert pattern dialog',
    route: EDITOR,
    // Shift+F10 on the board opens the dialog for the cell under its cursor.
    open: async (page) => {
      await page.getByRole('application').first().focus();
      await page.keyboard.press('Shift+F10');
      await dialogShows(page);
    },
  },
  {
    name: 'save board dialog',
    route: EDITOR,
    open: async (page) => {
      await page.locator('.playground-header-actions .btn-primary').click();
      await dialogShows(page);
    },
  },
  {
    name: 'play toast',
    route: 'play',
    // M asks to edit the default board, which is a system pattern, so a toast says it can't be.
    open: async (page) => {
      await keepToastsOpen(page);
      await page.keyboard.press('m');
      await page.locator('.wm-toast-visible').waitFor();
    },
  },
  {
    name: 'explore toast',
    route: 'explore',
    // Favoriting a pattern shows Explore's own toast, with a link to the profile's favorites.
    open: async (page) => {
      await keepToastsOpen(page);
      await page.locator('.explore-favorite-btn').first().click();
      await page.locator('.wm-toast-visible').waitFor();
    },
  },
  {
    name: 'backup restore review',
    route: 'settings',
    // A backup to restore shows what it holds and asks before replacing anything.
    open: async (page) => {
      await chooseBackupFile(page);
      await page.locator('.settings-backup-review').waitFor();
    },
  },
  {
    name: 'refused backup',
    route: 'settings',
    // Another app's backup is refused with a message that names the app.
    open: async (page) => {
      await chooseBackupFile(page, { app: 'sub-killer' });
      await page.locator('.settings-backup-problem').waitFor();
    },
  },
];
