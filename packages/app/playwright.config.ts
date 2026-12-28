import { defineConfig, devices } from '@playwright/test';
import { BASE_PATH } from './e2e/basePath';
import { SIGNED_IN_PORT, SIGNED_IN_URL } from './e2e/signedIn';

const PORT = 4173;
const ORIGIN = `http://127.0.0.1:${PORT}`;
// Production builds drop the pseudo-locales, so the pages are served from an `e2e` mode build.
// It goes under node_modules so it never overwrites the production build in `build/`.
const OUT_DIR = '../../node_modules/.cache/pseudo-locale/app';

export default defineConfig({
  testDir: './e2e',
  testMatch: [
    'pseudo-locale.e2e.ts',
    'spanish-layout.e2e.ts',
    'rtl-layout.e2e.ts',
    'rtl-names.e2e.ts',
    'language-shell.e2e.ts',
  ],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    // The trailing slash keeps Vite's base path when a test opens a relative route.
    baseURL: `${ORIGIN}${BASE_PATH}`,
    ...devices['Desktop Chrome'],
    reducedMotion: 'reduce',
  },
  webServer: [
    {
      command: `npx vite build --mode e2e --outDir ${OUT_DIR} --emptyOutDir && npx vite preview --outDir ${OUT_DIR} --host 127.0.0.1 --port ${PORT} --strictPort`,
      env: { VITE_BASE_URL: BASE_PATH },
      url: `${ORIGIN}${BASE_PATH}`,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
    },
    {
      // Hosted sign-in is off in that build, so the Account checks use a development server.
      command: `npx vite --host 127.0.0.1 --port ${SIGNED_IN_PORT} --strictPort`,
      env: { VITE_BASE_URL: BASE_PATH, VITE_LOCAL_IDENTITY: '1' },
      url: SIGNED_IN_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
    },
  ],
});
