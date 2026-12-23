import { PixelDocumentError } from '../domain/documentChecks';
import i18n from './config';
import { errorText, failureText } from './errorText';
import { PixelArtError } from './PixelArtError';

const en = i18n.getFixedT('en');
const es = i18n.getFixedT('es');

const invalid = new PixelDocumentError([
  new PixelArtError('docUnknownField', { field: 'extra' }),
  new PixelArtError('docInteger', { field: 'plays', min: 0, max: 65_536 }),
]);

describe('errorText', () => {
  test('lists every problem of an invalid document in the reader’s language', () => {
    expect(errorText(en, invalid)).toBe(
      'Invalid pixel document: unknown field "extra", plays must be an integer 0–65,536',
    );
    expect(errorText(es, invalid)).toBe(
      'Documento de pixel art no válido: campo desconocido "extra" y plays debe ser un número entero entre 0 y 65.536',
    );
  });

  test('picks the plural form from the count', () => {
    const one = new PixelArtError('docRowCount', { field: 'frames[0].rows', count: 1 });
    const many = new PixelArtError('docRowCount', { field: 'frames[0].rows', count: 1_000 });
    expect(errorText(en, one)).toBe('frames[0].rows must contain 1 row');
    expect(errorText(en, many)).toBe('frames[0].rows must contain 1,000 rows');
    expect(errorText(es, one)).toBe('frames[0].rows debe contener 1 fila');
    expect(one.message).toBe('frames[0].rows must contain 1 row');
    expect(many.message).toBe('frames[0].rows must contain 1000 rows');
  });

  test('translates a failure that has a message to translate, and otherwise shows its text', () => {
    const localized = new PixelArtError('canvasError', { code: 'unsafe_path' });
    expect(failureText(es, { error: 'Artwork x is not a regular file.', localized })).toBe(
      'El servidor del lienzo no pudo completar la solicitud (unsafe_path).',
    );
    expect(failureText(es, { error: 'Quota exceeded.' })).toBe('Quota exceeded.');
  });
});
