import type { Translation } from '@game-of-life/i18n';
import type enErrors from './enErrors';

/** The Spanish translations for the error messages. */
const esErrors: Translation<typeof enErrors> = {
  frameSize: 'El ancho y el alto del fotograma deben medir entre 1 y {{max, number}} píxeles.',
  marginRange: 'Los márgenes y el espaciado deben ser números enteros de 0 a {{max, number}}.',
  noFramesFit: 'No cabe ningún fotograma completo. Reduce el tamaño del fotograma o los márgenes.',
  cellRange: 'Elige una primera y una última celda en orden, de 1 a {{max, number}}.',
  frameLimit_one: 'Selecciona como máximo {{count, number}} fotograma con este tamaño.',
  frameLimit_many: 'Selecciona como máximo {{count, number}} de fotogramas con este tamaño.',
  frameLimit_other: 'Selecciona como máximo {{count, number}} fotogramas con este tamaño.',
  animationName: 'Usa un nombre de animación de 1 a {{max, number}} caracteres.',
  chooseCells: 'Elige una primera y una última celda.',
  frameDelay: 'Usa un retardo de fotograma de 0–{{max, number}} ms.',
  playCount: 'Usa un número de repeticiones de 0–{{max, number}} (0 repite siempre).',
  animationLimit_one: 'Usa como máximo {{count, number}} animación de hoja de sprites.',
  animationLimit_many: 'Usa como máximo {{count, number}} de animaciones de hoja de sprites.',
  animationLimit_other: 'Usa como máximo {{count, number}} animaciones de hoja de sprites.',
  animationNamesDistinct: 'Los nombres de las animaciones deben ser distintos.',
  chooseSheetAnimation: 'Elige una animación de la hoja para exportar.',
  sheetNotEditable: 'Esta hoja de sprites no se puede cambiar ahora mismo.',
  pngTooLarge: 'Elige un PNG de {{size, number}} MB como máximo.',
  pngInvalid: 'Este archivo no es un PNG válido. Elige una hoja de sprites PNG estática.',
  pngDimensions:
    'El PNG debe caber en {{side, number}} píxeles por lado y {{pixels, number}} píxeles en total.',
  pngAnimated: 'No se admiten PNG animados. Elige una hoja estática.',
  pngDecode: 'No se pudo decodificar el PNG. Prueba a exportar la hoja de nuevo.',
  pngMismatch: 'El PNG decodificado no coincide con sus dimensiones declaradas.',
  pngUnreadable: 'Este navegador no pudo leer los píxeles del PNG.',
  gifDelay: 'El retardo de fotograma debe ser un número de milisegundos no negativo.',
  gifNoFrames: 'Un GIF necesita al menos un fotograma.',
  gifFrameLimit_one: 'Un GIF admite como máximo {{count, number}} fotograma.',
  gifFrameLimit_many: 'Un GIF admite como máximo {{count, number}} de fotogramas.',
  gifFrameLimit_other: 'Un GIF admite como máximo {{count, number}} fotogramas.',
  gifInvalidImage: 'Todos los fotogramas del GIF deben ser imágenes de píxeles válidas.',
  gifFrameSize: 'Todos los fotogramas del GIF deben tener el mismo ancho y alto.',
  gifScale: 'La escala del GIF debe ser una de {{scales}}',
  gifPlays: 'Las repeticiones deben ser 0 (siempre) o un número entero de hasta {{max}}.',
  gifColors: 'Un GIF admite como máximo {{max, number}} colores entre todos los fotogramas.',
  gifTooLarge: 'El GIF superaría los {{max}} bytes.',
  fileTooLarge: 'El archivo es demasiado grande para ser un documento de pixel art.',
  storageFull:
    'El almacenamiento del navegador está lleno. Exporta el JSON o libera espacio y vuelve a intentarlo.',
  storageUnavailable: 'El almacenamiento del navegador no está disponible: {{detail}}',
  alreadyExists: 'La obra {{id}} ya existe; no se sobrescribirá.',
  deletedSinceOpened: 'La obra guardada se eliminó después de abrirla.',
  changedSinceEdits: 'La obra guardada cambió desde que empezaron estas ediciones.',
  changedBeforeDelete: 'La obra guardada cambió; vuelve a abrirla antes de eliminarla.',
  canvasDisconnected:
    'Se perdió la conexión con el servidor del lienzo; los guardados del agente en esta obra quedan bloqueados hasta que se reconecte.',
  canvasUnreachable: 'No se puede acceder al servidor del lienzo ({{detail}}).',
  canvasStatus: 'El servidor del lienzo respondió {{status}}.',
  disconnected: 'Desconectado.',
};

export default esErrors;
