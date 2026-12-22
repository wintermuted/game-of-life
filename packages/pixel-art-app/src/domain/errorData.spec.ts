import { PixelArtError } from '../i18n/PixelArtError';
import { PixelDocumentError } from './documentChecks';
import { fromErrorData, toErrorData } from './errorData';

const invalid = new PixelDocumentError([
  new PixelArtError('docUnknownField', { field: 'extra' }),
  new PixelArtError('docPixelsLength', { field: 'pixels', count: 4 }),
]);

describe('error data', () => {
  test('round-trips an invalid document with each of its problems through JSON', () => {
    const data: unknown = JSON.parse(JSON.stringify(toErrorData(invalid)));
    expect(data).toStrictEqual({
      key: 'invalidDocument',
      values: {},
      problems: [
        { key: 'docUnknownField', values: { field: 'extra' } },
        { key: 'docPixelsLength', values: { field: 'pixels', count: 4 } },
      ],
    });
    const read = fromErrorData(data);
    expect(read).toBeInstanceOf(PixelDocumentError);
    expect(read?.message).toBe(
      'Invalid pixel document: unknown field "extra"; pixels must contain 4 entries, one per pixel',
    );
  });

  test('reads a single message with its values', () => {
    const read = fromErrorData({ key: 'artworkNotFound', values: { id: 'cat-0001' } });
    expect(read).toBeInstanceOf(PixelArtError);
    expect({ key: read?.key, values: read?.values }).toStrictEqual({
      key: 'artworkNotFound',
      values: { id: 'cat-0001' },
    });
  });

  test.each([
    ['non-objects', 'notOwner'],
    ['unknown keys', { key: 'serverOnly', values: {} }],
    ['inherited keys', { key: 'toString', values: {} }],
    ['plural suffixes', { key: 'docRowCount_one', values: { field: 'rows', count: 1 } }],
    ['plural messages without a count', { key: 'docRowCount', values: { field: 'rows' } }],
    ['values that are not text or numbers', { key: 'artworkNotFound', values: { id: [1] } }],
    ['invalid documents without problems', { key: 'invalidDocument', values: {} }],
    [
      'invalid documents with an unknown problem',
      { key: 'invalidDocument', values: {}, problems: [{ key: 'serverOnly', values: {} }] },
    ],
    [
      'nested invalid documents',
      {
        key: 'invalidDocument',
        values: {},
        problems: [{ key: 'invalidDocument', values: {}, problems: [{ key: 'docNotJson' }] }],
      },
    ],
  ])('rejects %s', (_label, data) => {
    expect(fromErrorData(data)).toBeNull();
  });
});
