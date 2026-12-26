import type app from './enApp';
import type { Translation } from './translation';

/** The Spanish text for the app's name, page titles and HTML shell. */
const esApp: Translation<typeof app> = {
  title: 'Juego de la Vida',
  documentTitle: 'Juego de la Vida | Dibuja, cambia las reglas y comparte',
  pageTitle: '{{page}} | Juego de la Vida',
  playTitle: '{{board}} | Jugar | Juego de la Vida',
  editTitle: '{{board}} | Editar | Juego de la Vida',
  notFoundTitle: 'Página no encontrada | Juego de la Vida',
  description:
    'Prueba un patrón inicial, cambia de conjunto de reglas y comparte el tablero por URL. Guarda tus experimentos en el navegador.',
  noscript: 'Necesitas activar JavaScript para usar esta aplicación.',
  alphaBadge: 'Alfa',
};

export default esApp;
