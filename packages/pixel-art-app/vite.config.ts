import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

const packageDirectory = import.meta.dirname;

// The Copilot canvas server (.github/extensions/pixel-art-builder/server.mjs) adds its
// backend plugin inline, so ordinary dev, test and build runs never load server code.
export default defineConfig({
  plugins: [react()],
  root: packageDirectory,
  base: process.env.VITE_BASE_URL || '/',
  resolve: {
    alias: {
      // Only the generic canvas helpers; the Life grid components stay out of this bundle.
      '@game-of-life/ui-grid/canvas': path.resolve(packageDirectory, '../ui-grid/src/canvas.ts'),
      '@game-of-life/i18n': path.resolve(packageDirectory, '../i18n/src/index.ts'),
    },
  },
  server: {
    port: 3100,
    strictPort: false,
    fs: {
      strict: true,
      allow: ['.', '../ui-grid/src', '../i18n/src', '../../node_modules'].map((directory) =>
        path.resolve(packageDirectory, directory),
      ),
    },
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
});
