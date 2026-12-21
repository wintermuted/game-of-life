import type { Translation } from '@game-of-life/i18n';
import type enMessages from './enMessages';

/** The Spanish translations for the notices and error prefixes. */
const esMessages: Translation<typeof enMessages> = {
  listFailed: 'No se pudieron listar las obras guardadas: {{detail}}',
  listDraftsFailed: 'No se pudieron listar los borradores recuperables: {{detail}}',
  changedWhileDirty:
    'Esta obra se cambió en otro lugar mientras tienes ediciones sin guardar. Guárdala como copia para conservar ambas versiones.',
  deletedElsewhere: 'Esta obra se eliminó en otro lugar; al guardarla se creará de nuevo.',
  changedElsewhere:
    'Esta obra se cambió en otro lugar. Guárdala como copia para conservar tus ediciones.',
  reloaded: 'Se recargó «{{name}}» tras cambiarse en otro lugar.',
  draftFailed: 'Las ediciones sin guardar no se pudieron respaldar como borrador: {{detail}}',
  notSaved:
    'No se guardó: {{detail}} Tus ediciones siguen abiertas; guárdalas como copia para conservar ambas versiones.',
  saveFailed: 'No se pudo guardar; tus ediciones siguen abiertas. {{detail}}',
  saved: 'Se guardó «{{name}}» en {{place}}.',
  copyName: '{{name}} (copia)',
  copyFailed: 'No se guardó la copia; tus ediciones siguen abiertas. {{detail}}',
  savedAsCopy:
    'Tus ediciones se guardaron como «{{name}}»; la obra guardada más reciente se dejó intacta.',
  openFailed: 'No se pudo abrir la obra: {{detail}}',
  deleteFailed: 'No se pudo eliminar la obra: {{detail}}',
  recoverFailed: 'No se pudo recuperar el borrador: {{detail}}',
  recovered: 'Se recuperó el borrador sin guardar de «{{name}}». Guarda para conservarlo.',
  discardFailed: 'No se pudo descartar el borrador: {{detail}}',
  imported: 'Se importó «{{name}}» como obra nueva. Guarda para conservarla.',
  importFailed: 'Error al importar: {{detail}}',
  openedExample: 'Se abrió el ejemplo «{{name}}» como obra nueva. Guarda para conservar tu copia.',
  exportJsonFailed: 'Error al exportar JSON: {{detail}}',
  exportPngFailed: 'Error al exportar PNG: {{detail}}',
  exportGifFailed: 'Error al exportar GIF: {{detail}}',
  loadFrameFailed: 'No se pudo cargar «{{name}}»: {{detail}}',
  startupStorage:
    '{{detail}} Los guardados duran solo en esta pestaña; exporta el JSON para conservar tu trabajo.',
  startupCanvas:
    'No se pudo abrir la obra {{id}}: {{detail}} Consulta la lista de borradores recuperables.',
  missingCredentials:
    'A este enlace del lienzo le faltan las credenciales del panel. Vuelve a abrir el lienzo del Creador de pixel art.',
};

export default esMessages;
