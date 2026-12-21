import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { checkCatalogs, readSourceFiles } from '../../../../tools/i18n/catalog-check';
import en from './locales/en';
import es from './locales/es';

const packagesDir = resolve(import.meta.dirname, '../../..');

describe('catalogs', () => {
  test('Spanish matches English and every key in use exists', async () => {
    const files = await readSourceFiles(resolve(packagesDir, 'pixel-art-app', 'src'), {
      cwd: packagesDir,
    });

    expect(
      checkCatalogs({
        resources: { en: { translation: en }, es: { translation: es } },
        files,
        ignoreLanguages: ['en-XA', 'en-Arab'],
      }),
    ).toEqual([]);
  });
});
