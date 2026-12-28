import type backup from './enBackup';
import type { Translation } from './translation';

/** The Spanish text of the Settings page's backup and restore section. */
const esBackup: Translation<typeof backup> = {
  title: 'Copia de seguridad y restauración',
  description:
    'Guarda en un archivo todo lo que esta aplicación conserva en este navegador: tus tableros guardados, recientes y favoritos, los nombres de tableros, el historial de bifurcaciones, el perfil, el modo de almacenamiento, el tema y el idioma. Restaura el archivo en otro navegador o en otro sitio para seguir donde lo dejaste. El archivo se queda en tu dispositivo; no se sube nada.',
  backUp: 'Copiar todos los datos',
  restore: 'Restaurar una copia',
  chooseFile: 'Archivo de copia que restaurar',
  reviewTitle: '¿Restaurar esta copia?',
  reviewDate: 'Esta copia es del {{date}}. Contiene:',
  savedBoards_one: '{{count, number}} tablero guardado',
  savedBoards_many: '{{count, number}} de tableros guardados',
  savedBoards_other: '{{count, number}} tableros guardados',
  recentBoards_one: '{{count, number}} tablero reciente',
  recentBoards_many: '{{count, number}} de tableros recientes',
  recentBoards_other: '{{count, number}} tableros recientes',
  favoriteBoards_one: '{{count, number}} favorito',
  favoriteBoards_many: '{{count, number}} de favoritos',
  favoriteBoards_other: '{{count, number}} favoritos',
  forkOrigins_one: '{{count, number}} registro de bifurcación',
  forkOrigins_many: '{{count, number}} de registros de bifurcación',
  forkOrigins_other: '{{count, number}} registros de bifurcación',
  boardNames_one: '{{count, number}} nombre de tablero',
  boardNames_many: '{{count, number}} de nombres de tablero',
  boardNames_other: '{{count, number}} nombres de tablero',
  preferences: 'Tu perfil, el modo de almacenamiento, el tema y el idioma',
  reviewWarning:
    'Al restaurar se reemplaza todo lo que esta aplicación conserva en este navegador, tanto en el almacenamiento local como en el de sesión. No se puede deshacer.',
  replace: 'Reemplazar mis datos',
  cancel: 'Cancelar',
  downloaded: 'Copia descargada como <value>{{file}}</value>',
  restored: 'Copia restaurada',
  canceled: 'Restauración cancelada. No se cambió nada.',
  problems: {
    malformed: 'Este archivo no es una copia de Game of Life o está dañado. No se cambió nada.',
    otherApp:
      'Este archivo es una copia de <value>{{app}}</value>, no de Game of Life. No se cambió nada.',
    newerSchema:
      'Esta copia usa un formato más nuevo del que esta versión de Game of Life puede leer. No se cambió nada.',
    restoreFailed:
      'No se pudo restaurar la copia, así que no se cambió nada. Puede que el navegador se haya quedado sin espacio de almacenamiento.',
  },
};

export default esBackup;
