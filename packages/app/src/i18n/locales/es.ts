import type en from './en';
import about from './esAbout';
import data from './esData';
import play from './esPlay';
import type { Translation } from './translation';

/** The Spanish translations for the app, in the default namespace. */
const es: Translation<typeof en> = {
  app: {
    title: 'Juego de la Vida',
    documentTitle: 'Juego de la Vida | Dibuja, cambia las reglas y comparte',
    description:
      'Prueba un patrón inicial, cambia de conjunto de reglas y comparte el tablero por URL. Guarda tus experimentos en el navegador.',
    noscript: 'Necesitas activar JavaScript para usar esta aplicación.',
    alphaBadge: 'Alfa',
  },
  account: {
    title: 'Cuenta',
    session: 'Sesión del navegador',
    localBoards:
      'Juega sin iniciar sesión o accede a tu cuenta. Los tableros del navegador permanecen locales; iniciar sesión no los sube ni sincroniza. Los tableros que guardas en tu cuenta aparecen en Mis tableros.',
    continuePlaying: 'Seguir jugando',
    disabled:
      'El inicio de sesión solo está disponible en la integración local de identidad, no en esta vista previa estática.',
    loading: 'Comprobando tu sesión...',
    anonymous:
      'No hay una sesión activa de Game of Life. Puedes seguir jugando sin iniciar sesión.',
    authenticated: 'Sesión iniciada con Player Character.',
    unavailable:
      'El servicio de identidad no está disponible. No se pudo comprobar tu sesión; puedes seguir jugando sin iniciar sesión.',
    redirecting: 'Abriendo Player Character...',
    failure:
      'No se pudo completar la solicitud de cuenta. Comprueba tu sesión e inténtalo de nuevo.',
    identityOnly:
      'Esto solo confirma tu identidad. Esta integración no proporciona correo electrónico ni datos de perfil.',
    appIdentity: 'Identificador de cuenta de Game of Life',
    logoutScope:
      'Cerrar sesión termina primero la sesión de esta aplicación. Player Character te pide confirmar el cierre de la sesión de este navegador en las aplicaciones conectadas. Otros dispositivos mantienen su sesión.',
    signIn: 'Iniciar sesión con Player Character',
    checkSession: 'Comprobar sesión',
    deletionTitle: 'Eliminar cuenta compartida',
    deletionImpact:
      'La eliminación afecta a Player Character y a todas las aplicaciones inscritas, incluidos los tableros privados de Game of Life. Se cierran todas las sesiones de la cuenta. Se conservan los tableros del navegador y las cuadrículas sin guardar. Revisa las aplicaciones afectadas, verifica tu contraseña y confirma en Player Character. Su página de estado muestra el progreso; abrirla no elimina nada.',
    reviewDeletion: 'Revisar eliminación de cuenta compartida (abre una pestaña nueva)',
    idleWarning:
      'Tu sesión del navegador termina en menos de un minuto. Elige Mantener sesión iniciada para seguir usando los tableros de la cuenta.',
    staySignedIn: 'Mantener sesión iniciada',
    editsKept:
      'Se conservan tu cuadrícula editada y los tableros del navegador. Puedes seguir jugando sin iniciar sesión.',
    localProfile: 'Perfil local',
    myBoardsNote: 'Abre, copia y elimina los tableros guardados en esta cuenta.',
    profileNote:
      'El perfil local y sus etiquetas de tableros son ajustes exclusivos del navegador, no tu cuenta autenticada.',
    nav: {
      loading: 'Comprobando sesión',
      anonymous: 'Iniciar sesión',
      authenticated: 'Cuenta',
      unavailable: 'Cuenta no disponible',
    },
  },
  myBoards: {
    title: 'Mis tableros',
    subtitle:
      'Tableros guardados en tu cuenta. Te acompañan en cualquier navegador donde inicies sesión.',
    newBoard: 'Nuevo tablero',
    refresh: 'Actualizar lista',
    name: 'Nombre',
    updated: 'Último guardado',
    actions: 'Acciones',
    open: 'Abrir en Jugar',
    openNamed: 'Abrir {{title}} en Jugar',
    browserNote: 'Los tableros guardados solo en este navegador están en tu',
  },
  accountBoards: {
    title: 'Tableros de cuenta',
    separate:
      'Los tableros de cuenta son guardados privados en PostgreSQL, separados de los tableros del navegador. Se guardan las celdas, colores y reglas actuales. Los guardados y borradores del navegador nunca se suben automáticamente ni se sincronizan.',
    name: 'Nombre del tablero de cuenta',
    saveNew: 'Guardar nuevo tablero de cuenta',
    update: 'Guardar de nuevo (revisión {{revision}})',
    list: 'Listar tableros de cuenta',
    empty: 'No hay tableros guardados en esta cuenta.',
    revision: 'Revisión {{revision}}',
    recordSummary: '{{title}} — Revisión {{revision}}',
    load: 'Cargar',
    loadNamed: 'Cargar {{title}}',
    confirmLoad: 'Reemplazar el editor con el tablero de cuenta',
    replaceWarning:
      'Cargar reemplaza el tablero editado solo después de completar la solicitud. Se reemplazarán los cambios sin guardar; se conservan los originales del navegador. Cancela para guardarlos primero.',
    cancel: 'Cancelar',
    detached:
      'Se conservó el tablero editado, pero su destino de cuenta está desconectado. Comprueba tu sesión y vuelve a cargarlo explícitamente para actualizar el original, o guarda una nueva copia.',
    pending: 'Esperando al servicio de tableros de cuenta...',
    saved: 'Tablero de cuenta guardado. No se cambiaron el editor ni los originales del navegador.',
    loaded: 'Tablero de cuenta cargado en el editor. No se cambiaron los originales del navegador.',
    listed: 'Lista de tableros de cuenta actualizada.',
    delete: 'Eliminar',
    deleteNamed: 'Eliminar {{title}}',
    confirmDelete: 'Confirmar eliminación del tablero de cuenta',
    deleteWarning:
      '¿Eliminar "{{title}}" (revisión {{revision}}) de la cuenta {{destination}}? No se puede deshacer. Se conservarán el editor y los originales del navegador. No se eliminará una revisión más reciente.',
    deleted:
      'Tablero de cuenta eliminado. Se conservaron el editor y los originales del navegador.',
    delete_unconfirmed:
      'No se pudo confirmar la eliminación. Se conservaron el editor y los originales del navegador. Comprueba tu sesión y lista los tableros para verificar si se completó. Si sigue en la lista, confirma de nuevo; los reintentos no eliminan una revisión más reciente.',
    importTitle: 'Copiar tableros del navegador a esta cuenta',
    importNote:
      'Elige tableros guardados del modo de almacenamiento actual del navegador. Solo se copian las instantáneas seleccionadas; los originales, favoritos y borradores no cambian. No hay subidas ni sincronización automáticas.',
    chooseLocal: 'Elegir tableros del navegador',
    selectLocal: 'Seleccionar tableros del navegador para copiar',
    localEmpty: 'No hay tableros guardados en el modo de almacenamiento actual.',
    reviewImport: 'Revisar copias seleccionadas / reintentar',
    confirmImport: 'Confirmar copia a esta cuenta',
    importDestination_one:
      '¿Copiar {{count, number}} tablero seleccionado a la cuenta {{destination}}? Los originales quedan intactos. Reintentar la misma instantánea no crea duplicados ni sobrescribe cambios más recientes de la cuenta.',
    importDestination_other:
      '¿Copiar {{count, number}} tableros seleccionados a la cuenta {{destination}}? Los originales quedan intactos. Reintentar la misma instantánea no crea duplicados ni sobrescribe cambios más recientes de la cuenta.',
    importDestination_many:
      '¿Copiar {{count, number}} de tableros seleccionados a la cuenta {{destination}}? Los originales quedan intactos. Reintentar la misma instantánea no crea duplicados ni sobrescribe cambios más recientes de la cuenta.',
    notImported: 'Sin copiar.',
    imported:
      'Copia confirmada (o ya copiada). Se conservaron los cambios más recientes de la cuenta.',
    importPending:
      'Copiando tableros seleccionados. Los resultados aparecen junto a cada original.',
    import_stopped:
      'La copia se detuvo porque cambió la sesión o no se confirmó una respuesta. Se conservan las copias completadas. Comprueba tu sesión y reintenta los tableros pendientes; no se duplicarán.',
    import_conflict: 'Este recibo corresponde a datos diferentes. No se realizaron cambios.',
    import_deleted:
      'Esta instantánea ya se copió y su copia de cuenta fue eliminada. No se volvió a crear. Para crear otra copia, cambia y guarda explícitamente el tablero del navegador primero.',
    local_unavailable:
      'No se pudieron leer los tableros del navegador. Los originales no cambiaron.',
    unavailable:
      'El servicio de tableros o identidad no está disponible. Se conservaron tus cambios y originales del navegador. Comprueba tu sesión y reintenta; un guardado puede no estar confirmado, así que lista los tableros antes de volver a guardar una nueva copia.',
    invalid_board: 'Se rechazaron los datos del tablero. Se conservaron tus cambios.',
    session_ended:
      'Tu sesión terminó. Se conservaron tus cambios. Inicia sesión para usar los tableros de cuenta.',
    session_changed:
      'La cuenta o sesión del navegador cambió. Se conservaron tus cambios. Comprueba tu sesión y carga el tablero de cuenta deseado antes de actualizarlo.',
    board_not_found:
      'Este tablero no está disponible para la cuenta actual. Se conservaron tus cambios.',
    revision_conflict:
      'Otro guardado cambió este tablero. Se conservaron tus cambios y el original guardado más reciente. Lista y carga explícitamente la nueva revisión, o guarda tus cambios como un nuevo tablero de cuenta.',
    request_too_large:
      'El guardado serializado supera el límite de seguridad de solicitudes del servicio local (8 MB). Se conservaron tus cambios; no se guardó ningún tablero.',
    editor_changed:
      'El editor cambió durante la carga. No se aplicó el resultado. Pausa la edición y vuelve a cargar.',
  },
  nav: {
    home: 'Inicio',
    play: 'Jugar',
    explore: 'Explorar',
    about: 'Acerca de',
    user: 'Usuario',
    userMenu: 'Menu de usuario',
    profile: 'Perfil',
    settings: 'Configuracion',
    signOut: 'Cerrar sesion',
    openMenu: 'Abrir menú',
    closeMenu: 'Cerrar menú',
    toggleDarkMode: 'Cambiar modo oscuro',
    darkTheme: 'Oscuro',
    lightTheme: 'Claro',
    viewSource: 'Ver código fuente en GitHub',
    primaryNavigation: 'Navegación principal',
    changeLanguage: 'Cambiar idioma',
  },
  footer: {
    label: 'Pie global',
    blurb: 'Laboratorio del Juego de la Vida de Conway',
    sourceLink: 'Codigo abierto en GitHub',
    releaseLink: 'Version actual',
    shortcuts: {
      menuLabel: 'Atajos de teclado',
      title: 'Atajos de teclado',
      currentContext: 'Contexto actual: {{place}}',
      focusHint:
        'Las teclas rapidas solo funcionan cuando el foco no esta dentro de un campo de entrada, selector, area de texto o boton.',
      controlPrefix: 'Control: {{control}}',
      availableNow: 'Disponibles ahora',
      allShortcuts: 'Todos los atajos de la pagina de juego',
      noShortcutsHere: 'No hay atajos especificos activos en esta vista.',
      currentBadge: 'Actual',
      contextLanding: 'Pagina de inicio',
      contextPlaySelect: 'Selector de patrones',
      contextPlayEdit: 'Pagina de juego - Modo edicion',
      contextPlayRun: 'Pagina de juego - Modo ejecucion',
      contextExplore: 'Pagina Explorar',
      contextAbout: 'Pagina Acerca de',
      contextProfile: 'Pagina Perfil',
      contextSettings: 'Pagina Configuracion',
      actions: {
        panBoard: 'Mover el tablero',
        zoomBoard: 'Acercar o alejar el tablero',
        centerView: 'Centrar la vista del tablero',
        toggleSimulation: 'Iniciar o pausar simulacion',
        increaseSpeed: 'Aumentar velocidad de generacion',
        decreaseSpeed: 'Reducir velocidad de generacion',
        moveCursor: 'Mover el cursor del tablero enfocado; con Mayús, 10 celdas',
        useTool: 'Usar la herramienta seleccionada en la celda del cursor',
        insertPattern: 'Abrir el menú para insertar un patrón en el cursor',
      },
      controls: {
        panControls: 'Controles de desplazamiento',
        zoomControls: 'Controles de acercar y alejar',
        centerView: 'Control de centrar vista',
        startPause: 'Control de iniciar / pausar',
        increaseSpeed: 'Control de aumentar velocidad de generacion',
        decreaseSpeed: 'Control de reducir velocidad de generacion',
      },
    },
  },
  landing: {
    eyebrow: 'Laboratorio de Automatas Celulares',
    title: 'Bienvenido a Juego de la Vida',
    description:
      'Explora comportamientos emergentes a partir de reglas simples. Inicia el tablero interactivo, carga patrones iniciales y observa como emerge la complejidad.',
    enter: 'Entrar a la Simulacion',
    nextPattern: 'Mostrar el siguiente patron',
    patternCount: '{{current}} / {{total}}',
    about: 'Leer Acerca de',
    presetsTitle: 'Probar Un Patron',
    presetsDescription: 'Entra directamente al tablero con un patron precargado.',
    openPreset: 'Abrir Patron',
    presets: {
      default: {
        title: 'R-Pentomino',
        description:
          'La semilla clasica usada en esta app: pequena, pero con una evolucion sorprendentemente rica.',
      },
      gosper: {
        title: 'Canon Planeador de Gosper',
        description:
          'El primer patron finito famoso que emite una corriente infinita de planeadores.',
      },
      simkin: {
        title: 'Canon Planeador de Simkin',
        description:
          'Un canon planeador compacto de periodo 120 y contraparte moderna del de Gosper.',
      },
    },
    feature1: 'Cuadricula infinita interactiva',
    feature2: 'Patrones predefinidos y semillas personalizadas',
    feature3: 'Reglas configurables, diagnosticos y URLs compartibles',
    standardRulesetName: 'Conway',
  },
  ...play,
  ...data,
  about,
  explore: {
    title: 'Explorar Patrones',
    subtitle:
      'Explora patrones comunes del Juego de la Vida, ejecútalos al instante, clónalos a tus patrones guardados y marca favoritos para verlos en tu perfil.',
    searchPlaceholder: 'Buscar patrones o categorias',
    categoryFilterLabel: 'Categoria',
    categoryAll: 'Todas las categorias',
    showMoreFilterOptions: 'Mostrar {{count, number}} más',
    showFewerFilterOptions: 'Mostrar menos',
    noFiltersAvailable: 'No hay filtros disponibles.',
    sourceFilterLabel: 'Origen',
    authorFilterLabel: 'Autor',
    authorAll: 'Todos los autores',
    rulesetFilterLabel: 'Conjunto de reglas',
    rulesetAll: 'Todos los conjuntos de reglas',
    tagFilterLabel: 'Etiquetas',
    tagAll: 'Todas las etiquetas',
    rulesetCustom: 'Personalizado',
    sortLabel: 'Ordenar patrones',
    sortFavorites: 'Mas favoritos',
    sortForks: 'Mas clonados',
    sortName: 'Nombre',
    sortCategory: 'Categoria',
    sortUser: 'Usuario',
    sortDirectionLabel: 'Direccion',
    sortDirectionAsc: 'Ascendente',
    sortDirectionDesc: 'Descendente',
    groupByLabel: 'Agrupar patrones',
    groupNone: 'Sin agrupar',
    groupCategory: 'Categoria',
    groupRuleset: 'Conjunto de reglas',
    groupAuthor: 'Autor',
    viewModeLabel: 'Modo de vista',
    viewCards: 'Tarjetas',
    viewTable: 'Tabla',
    allPatternsGroupLabel: 'Todos los patrones',
    favoritesOnly: 'Solo favoritos',
    forkedOnly: 'Solo clonados',
    clearFilters: 'Limpiar filtros',
    resultsCount_one: '{{count, number}} patrón',
    resultsCount_other: '{{count, number}} patrones',
    resultsCount_many: '{{count, number}} de patrones',
    noResultsTitle: 'No se encontraron patrones',
    noResults: 'Ningun patron coincide con los filtros actuales.',
    tablePattern: 'Patron',
    tableSource: 'Origen',
    tableCategory: 'Categoria',
    tableRuleset: 'Conjunto de reglas',
    tableTags: 'Etiquetas',
    tableForks: 'Clones',
    tableStars: 'Estrellas',
    tableActions: 'Acciones',
    categoryLabel: 'Categoria: {{category}}',
    popularityLabel: 'Popularidad del patron',
    playPattern: 'Jugar',
    forkPattern: 'Clonar',
    viewFavorites: 'Ver favoritos',
    favorite: 'Estrellas',
    favorited: 'Con estrellas',
    forkSuffix: 'Clon',
    forkTitle: '{{name}} ({{suffix}})',
    labelWithValue: '{{label}}: {{value}}',
    sortDirectionColumnLabel: '{{direction}} - {{column}}',
  },
  profile: {
    title: 'Perfil',
    subtitle:
      'Administra los detalles de tu cuenta y vuelve rapido a estados guardados del tablero.',
    openPlayground: 'Abrir Tablero',
    user: {
      name: 'James Nyeholt',
      email: 'james@example.com',
      memberSince: 'Abril 2026',
      timezone: 'America/Los_Angeles',
      favoritePalette: 'Verde Clasico',
    },
    details: {
      memberSince: 'Miembro desde',
      timezone: 'Zona horaria',
      favoritePalette: 'Paleta favorita',
      boardsSaved: 'Tableros guardados',
    },
    savedBoards: {
      title: 'Tableros Guardados',
      items: {
        rpentomino: {
          title: 'Semilla R-Pentomino',
          updated: 'Actualizado hace 2 dias',
        },
        gosper: {
          title: 'Laboratorio Canon Gosper',
          updated: 'Actualizado hace 5 dias',
        },
        simkin: {
          title: 'Flujo Compacto Simkin',
          updated: 'Actualizado hace 1 semana',
        },
      },
    },
    recentBoards: {
      title: 'Tableros Recientes',
      items: {
        glider: {
          title: 'Calentamiento Planeador',
          updated: 'Abierto hace 45 minutos',
        },
        blinker: {
          title: 'Revision de Ritmo Blinker',
          updated: 'Abierto ayer',
        },
        pulsar: {
          title: 'Sandbox Pulsar',
          updated: 'Abierto hace 3 dias',
        },
      },
    },
    myBoards: {
      title: 'Mis Tableros',
      empty: 'Aun no hay tableros personales. Guarda un tablero no clonado para verlo aqui.',
    },
    createEmptyBoard: 'Crear tablero vacio',
    emptyBoardTitle: 'Tablero vacio',
    forkedBoards: {
      title: 'Tableros Clonados',
      empty: 'Aun no hay tableros clonados. Clona un tablero en Jugar para verlo aqui.',
    },
    stars: {
      title: 'Tableros con Estrellas',
      empty: 'Aun no hay estrellas. Marca tableros en Explorar para verlos aqui.',
    },
    tableBoard: 'Tablero',
    tableDetails: 'Origen',
    tableUpdated: 'Actualizado',
    tableLiveCells: 'Celulas',
    tableOriginFork: 'Clon de {{name}}',
    tableOriginMine: 'Mio',
    tableOriginLibrary: 'Biblioteca',
    forkedFrom: 'Clonado de {{name}}',
    removeStar: 'Quitar estrella',
    openBoard: 'Abrir Tablero',
    liveCells_one: '{{count, number}} célula viva',
    liveCells_other: '{{count, number}} células vivas',
    liveCells_many: '{{count, number}} de células vivas',
    storageModeLabel: 'Modo de almacenamiento',
    storageModeLine: '{{label}}: {{mode}}',
    summaryLabel: 'Resumen del perfil',
    persistenceNote:
      'Estos tableros se guardan solo en este navegador. Los tableros guardados en tu cuenta están en',
  },
  playStart: {
    title: 'Iniciar un Juego Nuevo',
    subtitle: 'Elige como quieres comenzar en Jugar.',
    emptyTitle: 'Crear Tablero Vacio',
    emptyDescription: 'Comienza con una cuadricula vacia y construye tu propio patron.',
    emptyAction: 'Comenzar Vacio',
    randomTitle: 'Patron Aleatorio del Sistema',
    randomDescription: 'Empieza con un patron integrado aleatorio de la biblioteca del sistema.',
    randomAction: 'Comenzar Aleatorio',
  },
  settings: {
    title: 'Configuracion',
    stubDescription:
      'Elige como guardar estado temporal mientras la persistencia de backend esta en progreso.',
    persistenceNote:
      'Estas opciones son provisionales en el navegador hasta que existan ajustes de cuenta en backend.',
    storage: {
      title: 'Almacenamiento del Navegador',
      description:
        'Tableros guardados, tableros recientes y datos de perfil se guardan en el almacenamiento seleccionado.',
      local: 'Almacenamiento local',
      localHint: 'Persiste en este dispositivo aunque cierres el navegador.',
      session: 'Almacenamiento de sesion',
      sessionHint: 'Se limpia cuando termina la sesion de la pestaña/ventana.',
      clearActive: 'Limpiar datos del almacenamiento activo',
      summaryTitle: 'Resumen de Datos Guardados',
      activeMode: 'Modo activo',
      savedTemplates: 'Plantillas guardadas',
      savedBoards: 'Tableros guardados',
      recentBoards: 'Tableros recientes',
      profileName: 'Nombre de perfil',
      profileEmail: 'Correo del perfil',
      savedListTitle: 'Titulos de tableros guardados',
      recentListTitle: 'Titulos de tableros recientes',
      emptyList: 'Aun no hay entradas guardadas',
    },
    messages: {
      storageSaved: 'Modo de almacenamiento actualizado',
      activeDataCleared: 'Datos del almacenamiento activo eliminados',
    },
  },
  signOut: {
    title: 'Cerrar sesion',
    stubDescription: 'Este es un flujo provisional de cierre de sesion.',
    persistenceNote: 'La autenticacion y el manejo de sesion se implementaran mas adelante.',
    returnToPlay: 'Volver a Jugar',
  },
  messages: {
    urlUpdated: 'URL actualizada con el patrón actual',
    urlCopied: 'URL copiada al portapapeles',
    urlCopyFailed: 'Error al copiar URL',
    hashCopied: 'Hash del patron copiado al portapapeles',
    hashCopyFailed: 'Error al copiar hash del patron',
    simulationStarted: 'Simulacion iniciada',
    simulationPaused: 'Simulacion en pausa',
    playModeEntered: 'Entraste en modo jugar',
    editModeEntered: 'Entraste en modo edicion',
    enterPlayModeToRun: 'Entra en modo jugar antes de ejecutar la simulacion',
    enterEditModeToInsertPattern: 'Entra en modo edicion antes de insertar un patron',
    generationSpeedChanged: 'Velocidad de generacion: {{level}}',
    pauseToInsertPattern: 'Pausa la simulacion antes de insertar un patron',
    boardUndoApplied: 'Se revirtio el cambio anterior del tablero',
    systemPatternInserted: 'Se inserto un patron del sistema',
    stampPatternSelected: 'Patron de estampado seleccionado',
    stampPatternApplied: 'Patron estampado en el tablero',
    stampRotationUpdated: 'Rotacion del sello: {{degrees}} grados',
    selectStampPatternFirst: 'Selecciona primero un patron inicial para estampar',
    selectionColorFilled: 'Celdas seleccionadas rellenadas con {{color}}',
    areaColorFilled: 'Area conectada rellenada con {{color}}',
    templateSaved: 'Plantilla guardada',
    rulesetApplied: 'Se aplico {{name}} ({{classification}})',
    customColorUpdated: 'Color personalizado actualizado: {{color}}',
    patternForked: 'Se clono {{name}} a tus patrones guardados',
    patternFavorited: 'Se agrego {{name}} a favoritos',
    patternUnfavorited: 'Se quito {{name}} de favoritos',
    stabilityDetectedTitle: 'Poblacion estable detectada',
    stabilityDetectedDescription:
      'El conteo de celulas vivas no cambio durante 20 generaciones. Simulacion en pausa.',
    gameOverTitle: 'Fin del juego',
    gameOverDescription: 'Ya no quedan celulas vivas en el tablero.',
    stabilityBannerTitle: 'Estabilidad lograda',
    stabilityBannerDescription:
      'El conteo de celulas vivas se mantuvo en {{liveCells}} durante {{generations}} generaciones.',
    returnToEditMode: 'Volver al modo edicion',
    continuePlaying: 'Continuar jugando',
  },
  patternSource: {
    system: 'Sistema',
    user: 'Usuario',
    byUser: 'Por {{name}}',
  },
  dialogs: {
    confirmReset: 'Confirmar Reinicio',
    resetMessage:
      '¿Estás seguro de que quieres reiniciar el juego? Esto borrará el estado actual y comenzará de nuevo.',
    close: 'Cerrar',
    cancel: 'Cancelar',
    yesReset: 'Sí, Reiniciar',
  },
};

export default es;
