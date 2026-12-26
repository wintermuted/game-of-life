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

/** The names that keep their capitals in Spanish text, wherever they fall. */
const SPANISH_NAMES = [
  // People, products and services.
  'James Nyeholt',
  'John Horton Conway',
  'Game of Life',
  'GitHub',
  'JavaScript',
  'Player Character',
  'PostgreSQL',
  'React',
  'TypeScript',
  'Wikipedia',
  'Wintermuted',
  // The game, its rulesets and the patterns the sample boards are named after.
  'Juego de la Vida',
  'Conway',
  'HighLife',
  'Día y Noche',
  'Vida sin Muerte',
  'Blinker',
  'Cañón Gosper',
  'Planeador',
  'Pulsar',
  'Simkin',
  // Keys.
  'Intro',
  'Mayús',
  // Pages and buttons that a text refers to.
  'Acerca de',
  'Configuración',
  'Continuar jugando',
  'Explorar',
  'Jugar',
  'Mantener sesión iniciada',
  'Mis tableros',
  'Perfil',
];

/** Returns the words in a text that take a capital but neither start a sentence nor are a name. */
function capitalisedWords(text: string): string[] {
  // Each name becomes a lowercase stand-in, so the word after it is still checked.
  const withoutNames = [...SPANISH_NAMES]
    .sort((first, second) => second.length - first.length)
    .reduce((rest, name) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return rest.replace(new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, 'gu'), 'name');
    }, text);
  return withoutNames
    .split(/[.!?:;|(¿¡"“”«»…]|\s[-–—]\s/u)
    .flatMap((part) => part.trim().split(/\s+/).slice(1))
    .filter((word) => /^\p{Lu}\p{Ll}/u.test(word));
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

  test('Spanish uses sentence case', () => {
    // Labels, headings and buttons capitalise only their first word: "Guardar como", not
    // "Guardar Como". Add a name that keeps its capitals to SPANISH_NAMES.
    const titleCased = spanish
      .flatMap(catalogText)
      .filter((text) => capitalisedWords(text).length > 0);

    expect(titleCased).toStrictEqual([]);
  });
});
