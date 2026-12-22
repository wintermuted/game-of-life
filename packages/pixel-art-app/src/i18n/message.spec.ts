import i18n from './config';
import { PixelArtError } from './PixelArtError';
import { Message, causeMessage, messageText } from './message';

describe('messageText', () => {
  test('translates a message and the error inside it in the language asked for', () => {
    const message: Message = {
      key: 'messages.loadFrameFailed',
      values: { name: 'walk.png', detail: causeMessage(new PixelArtError('fileTooLarge')) },
    };

    expect(messageText(i18n.getFixedT('en'), message)).toBe(
      'Could not load "walk.png": File is too large to be a pixel art document.',
    );
    expect(messageText(i18n.getFixedT('es'), message)).toBe(
      'No se pudo cargar «walk.png»: El archivo es demasiado grande para ser un documento de pixel art.',
    );
  });

  test('keeps the text of an error that has no catalog entry', () => {
    const message: Message = {
      key: 'messages.loadFrameFailed',
      values: { name: 'walk.png', detail: causeMessage(new Error('Network down')) },
    };

    expect(messageText(i18n.getFixedT('es'), message)).toBe(
      'No se pudo cargar «walk.png»: Network down',
    );
  });
});
