import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_URL || '/',
  resolve: {
    alias: {
      // Only the generic canvas helpers; the Life grid components stay out of this bundle.
      '@game-of-life/ui-grid/canvas': path.resolve(import.meta.dirname, '../ui-grid/src/canvas.ts'),
    },
  },
  server: {
    port: 3100,
    strictPort: false,
    fs: {
      strict: true,
      allow: ['.', '../ui-grid/src', '../../node_modules'].map((directory) =>
        path.resolve(import.meta.dirname, directory),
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
