import type { Translation } from '@game-of-life/i18n';
import type enSheet from './enSheet';

/** The Spanish translations for spritesheets and combined GIFs. */
const esSheet: Translation<typeof enSheet> = {
  sheet: {
    title: 'Animaciones de la hoja',
    add: 'Añadir animación',
    hintMove:
      'Arrastra el rango resaltado para moverlo, o arrastra desde fuera para seleccionar un rango nuevo. También puedes tocar ambos extremos o introducir sus números.',
    hintNew: 'Arrastra por las celdas, toca ambos extremos o introduce sus números.',
    hintAnchor: 'Celda {{cell, number}} seleccionada. Elige el otro extremo del rango.',
    animationName: 'Nombre de la animación',
    playsLabel: 'Repeticiones (0 = siempre)',
    save: 'Guardar animación',
    previewLabel: 'Vista previa de {{name}}',
    animation: 'Animación',
    summary_one:
      'Celdas {{first, number}}–{{last, number}} · {{count, number}} fotograma · {{delay, number}} ms',
    summary_many:
      'Celdas {{first, number}}–{{last, number}} · {{count, number}} de fotogramas · {{delay, number}} ms',
    summary_other:
      'Celdas {{first, number}}–{{last, number}} · {{count, number}} fotogramas · {{delay, number}} ms',
    edit: 'Editar animación',
    remove: 'Quitar animación',
    empty: 'Añade una animación para elegir y previsualizar un rango de celdas.',
    defaultName: 'Animación 1',
    canvas: 'Hoja de sprites completa',
  },
  import: {
    file: 'Hoja de sprites PNG',
    sample: 'O prueba una muestra',
    chooseSample: 'Elige una hoja de sprites',
    reading: 'Leyendo PNG…',
    defaultName: 'Hoja de sprites importada',
    frameWidth: 'Ancho del fotograma (px)',
    frameHeight: 'Alto del fotograma (px)',
    margins: 'Márgenes y espaciado',
    marginX: 'Margen izquierdo y derecho (px)',
    marginY: 'Margen superior e inferior (px)',
    gapX: 'Espaciado horizontal (px)',
    gapY: 'Espaciado vertical (px)',
    grid: 'Cuadrícula: {{columns, number}} × {{rows, number}} (columnas × filas). Las celdas se numeran de izquierda a derecha y luego de arriba abajo.',
    unusedEdges: 'Las celdas incompletas de los bordes se excluyen de la cuadrícula.',
    selectRange:
      'Selecciona el primer y el último fotograma en la hoja, o introduce sus números de celda.',
    anchor: 'Celda {{cell, number}} seleccionada. Selecciona el otro extremo del rango.',
    selected_one: '{{count, number}} fotograma seleccionado',
    selected_many: '{{count, number}} de fotogramas seleccionados',
    selected_other: '{{count, number}} fotogramas seleccionados',
    loop: {
      forever: 'Siempre',
      once: 'Una vez',
      count: 'Definir cantidad',
    },
    playCount: 'Número de repeticiones',
    delayInvalid: 'Introduce un retardo de fotograma de 0–{{max, number}} ms.',
    playsInvalid: 'Introduce un número de repeticiones de 2–{{max, number}}.',
    convertAlpha:
      'Convertir los píxeles parcialmente transparentes: por debajo del 50 % de opacidad pasan a transparentes; del 50 % en adelante pasan a opacos. Editar la hoja aplica esto a todo el PNG.',
    editLimit:
      'Editar hoja admite PNG de hasta {{max, number}} px por lado. Aun así, puedes importar los fotogramas seleccionados.',
    editSheet: 'Editar hoja',
    importFrames: 'Importar fotogramas',
    sampleLoadFailed: 'No se pudo cargar «{{name}}». Prueba a seleccionarla de nuevo.',
  },
  gif: {
    label: 'Combinar GIF',
    hint: 'Une obras guardadas, en orden, en un solo GIF.',
    empty: 'Primero guarda alguna obra; las piezas guardadas aparecerán aquí.',
    artwork: 'Obra',
    artworkOption: '{{name}} ({{width, number}}×{{height, number}})',
    add: 'Añadir al GIF',
    sameSize: 'Los fotogramas deben medir {{width, number}}×{{height, number}}, como el primero.',
    frames: 'Fotogramas del GIF',
    frameName: '{{number, number}}. {{name}}',
    moveUp: 'Subir',
    moveFrameUp: 'Subir el fotograma {{number, number}}',
    moveDown: 'Bajar',
    moveFrameDown: 'Bajar el fotograma {{number, number}}',
    remove: 'Quitar',
    removeFrame: 'Quitar el fotograma {{number, number}}',
    clear: 'Borrar fotogramas',
    name: 'Nombre del GIF',
    scale: 'Escala del GIF',
    scaleOption: '{{scale, number}}×',
    scaleSize: '{{scale, number}}× ({{width, number}} × {{height, number}})',
    export: 'Exportar GIF combinado',
    preview: 'Vista previa del GIF animado',
    defaultName: 'Animación',
  },
};

export default esSheet;
