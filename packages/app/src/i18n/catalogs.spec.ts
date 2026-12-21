import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { checkCatalogs, readSourceFiles } from '../../../../tools/i18n/catalog-check';
import en from './locales/en';
import es from './locales/es';
import { en as controlsEn, es as controlsEs } from './locales/uiControls';

const packagesDir = resolve(import.meta.dirname, '../../..');
// The catalogs serve the app and the UI libraries it shows, so their keys are checked too.
const sourcePackages = ['app', 'ui', 'ui-grid', 'ui-patterns', 'ui-controls'];

describe('catalogs', () => {
  test('Spanish matches English and every key in use exists', async () => {
    const files = (
      await Promise.all(
        sourcePackages.map((name) =>
          readSourceFiles(resolve(packagesDir, name, 'src'), { cwd: packagesDir }),
        ),
      )
    ).flat();

    expect(
      checkCatalogs({
        resources: {
          en: { translation: en, uiControls: controlsEn },
          es: { translation: es, uiControls: controlsEs },
        },
        files,
        ignoreLanguages: ['en-XA', 'en-Arab'],
      }),
    ).toEqual([]);
  });
});
