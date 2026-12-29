import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { runnerImport } from 'vite';

/** Loads a TypeScript module from src/ with Vite's module runner. */
async function load<T>(file: string): Promise<T> {
  const { module } = await runnerImport<T>(path.resolve(import.meta.dirname, file), {
    configFile: false,
    root: import.meta.dirname,
  });
  return module;
}

// https://vitejs.dev/config/
export default defineConfig(async ({ mode }) => {
  // Vite's module runner loads the build plugins, because Node can't import the TypeScript
  // catalogs, and Vite's coming native config loader can't import TypeScript from src/.
  const [shell, hosting, search] = await Promise.all([
    load<typeof import('./src/i18n/shell')>('src/i18n/shell.ts'),
    load<typeof import('./src/hosting')>('src/hosting.ts'),
    load<typeof import('./src/search')>('src/search.ts'),
  ]);
  // The deploy settings say where the build is hosted; without them it builds for a domain root.
  const base = hosting.readBasePath(process.env);
  // Only the old address's last build says the app has moved.
  const moved = hosting.readMovedNotice(process.env);
  if (
    process.env.VITE_HOSTED_IDENTITY !== undefined &&
    (process.env.VITE_HOSTED_IDENTITY !== '1' ||
      mode !== 'hosted-development' ||
      base !== '/' ||
      process.env.VITE_LOCAL_IDENTITY !== undefined)
  )
    throw new Error('Hosted identity requires its dedicated mode, root base and no local opt-in.');
  return {
    plugins: [
      react(),
      shell.localizedShell(),
      hosting.hosting(process.env),
      // robots.txt and sitemap.xml, once the other plugins have added their pages.
      search.searchFiles(process.env),
    ],
    base,
    define: {
      'import.meta.env.MOVED_TO': JSON.stringify(moved?.to ?? ''),
      'import.meta.env.MOVED_UNTIL': JSON.stringify(moved?.until ?? ''),
    },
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
