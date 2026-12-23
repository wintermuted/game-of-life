import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { runnerImport } from 'vite';

// https://vitejs.dev/config/
export default defineConfig(async ({ mode }) => {
  if (
    process.env.VITE_HOSTED_IDENTITY !== undefined &&
    (process.env.VITE_HOSTED_IDENTITY !== '1' ||
      mode !== 'hosted-development' ||
      process.env.VITE_BASE_URL !== '/' ||
      process.env.VITE_LOCAL_IDENTITY !== undefined)
  )
    throw new Error('Hosted identity requires its dedicated mode, root base and no local opt-in.');
  // Vite's module runner loads the shell plugin, because Node can't import the TypeScript catalogs.
  const { module: shell } = await runnerImport<typeof import('./src/i18n/shell')>(
    path.resolve(import.meta.dirname, 'src/i18n/shell.ts'),
    { configFile: false, root: import.meta.dirname },
  );
  return {
    plugins: [react(), shell.localizedShell()],
    base: process.env.VITE_BASE_URL || '/game-of-life/',
    resolve: {
      alias: {
        '@game-of-life/core': path.resolve(import.meta.dirname, '../core/src/index.ts'),
        '@game-of-life/i18n': path.resolve(import.meta.dirname, '../i18n/src/index.ts'),
        '@game-of-life/ui': path.resolve(import.meta.dirname, '../ui/src/index.ts'),
        '@game-of-life/ui-grid': path.resolve(import.meta.dirname, '../ui-grid/src/index.ts'),
        '@game-of-life/ui-patterns': path.resolve(
          import.meta.dirname,
          '../ui-patterns/src/index.ts',
        ),
        '@game-of-life/ui-controls': path.resolve(
          import.meta.dirname,
          '../ui-controls/src/index.ts',
        ),
        '@game-of-life/api': path.resolve(import.meta.dirname, '../api/src/index.ts'),
        '@game-of-life/util': path.resolve(import.meta.dirname, '../util/src/index.ts'),
      },
    },
    server: {
      port: 3000,
      open: process.env.VITE_LOCAL_IDENTITY !== '1',
      fs: {
        strict: true,
        allow: [
          '.',
          '../core',
          '../api',
          '../util',
          '../i18n',
          '../ui',
          '../ui-grid',
          '../ui-patterns',
          '../ui-controls',
          '../../node_modules',
        ].map((directory) => path.resolve(import.meta.dirname, directory)),
      },
      ...(process.env.VITE_LOCAL_IDENTITY === '1'
        ? {
            allowedHosts: ['host.docker.internal', 'app-a.localhost', 'app-b.localhost'],
            hmr: false,
          }
        : {}),
    },
    build: {
      outDir: 'build',
      sourcemap: true,
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/setupTests.ts',
      css: true,
    },
  };
});
