import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { checkCatalogs, readSourceFiles } from '../../../../tools/i18n/catalog-check';
import en from './locales/en';
import es from './locales/es';
import { en as controlsEn, es as controlsEs } from './locales/uiControls';

const packagesDir = resolve(import.meta.dirname, '../../..');
// The catalogs serve the app and the UI libraries it shows, so their keys are checked too.
const sourcePackages = ['app', 'ui', 'ui-grid', 'ui-patterns', 'ui-controls'];
const spanish = [es, controlsEs];

/** Returns every string in a catalog, at any depth, without its `{{interpolations}}`. */
function catalogText(catalog: unknown): string[] {
  if (typeof catalog === 'string') return [catalog.replace(/\{\{[^}]*\}\}/g, '')];
  if (catalog && typeof catalog === 'object') return Object.values(catalog).flatMap(catalogText);
  return [];
}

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

  test('Spanish words ending in -ción, -sión and -xión keep their accent', () => {
    // These endings always take an accent in the singular; plurals such as "opciones" don't.
    const unaccented = spanish
      .flatMap(catalogText)
      .flatMap((text) => text.match(/\p{L}*[csx]ion\b/giu) ?? []);

    expect(unaccented).toStrictEqual([]);
  });

  test('Spanish questions open with ¿', () => {
    const unopened = spanish
      .flatMap(catalogText)
      .filter((text) => text.split('?').length !== text.split('¿').length);

    expect(unopened).toStrictEqual([]);
  });
});
