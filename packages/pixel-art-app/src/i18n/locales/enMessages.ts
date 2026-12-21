/**
 * The English notices and error prefixes the editor shows after saving, opening, importing and
 * exporting. `{{detail}}` is the reason, already in the reader's language where it can be.
 */
const enMessages = {
  listFailed: 'Could not list saved artwork: {{detail}}',
  listDraftsFailed: 'Could not list recoverable drafts: {{detail}}',
  changedWhileDirty:
    'This artwork was changed elsewhere while you have unsaved edits. Save as a copy to keep both.',
  deletedElsewhere: 'This artwork was deleted elsewhere; saving will create it again.',
  changedElsewhere: 'This artwork was changed elsewhere. Save as a copy to keep your edits.',
  reloaded: 'Reloaded "{{name}}" after it was changed elsewhere.',
  draftFailed: 'Unsaved edits could not be backed up as a draft: {{detail}}',
  notSaved: 'Not saved: {{detail}} Your edits are still open; save them as a copy to keep both.',
  saveFailed: 'Save failed; your edits are still open. {{detail}}',
  saved: 'Saved "{{name}}" to {{place}}.',
  copyName: '{{name}} (copy)',
  copyFailed: 'Copy not saved; your edits are still open. {{detail}}',
  savedAsCopy: 'Saved your edits as "{{name}}"; the newer saved artwork was left intact.',
  openFailed: 'Could not open artwork: {{detail}}',
  deleteFailed: 'Could not delete artwork: {{detail}}',
  recoverFailed: 'Could not recover draft: {{detail}}',
  recovered: 'Recovered unsaved draft of "{{name}}". Save to keep it.',
  discardFailed: 'Could not discard draft: {{detail}}',
  imported: 'Imported "{{name}}" as a new artwork. Save to keep it.',
  importFailed: 'Import failed: {{detail}}',
  openedExample: 'Opened the "{{name}}" example as a new artwork. Save to keep your copy.',
  exportJsonFailed: 'JSON export failed: {{detail}}',
  exportPngFailed: 'PNG export failed: {{detail}}',
  exportGifFailed: 'GIF export failed: {{detail}}',
  loadFrameFailed: 'Could not load "{{name}}": {{detail}}',
  startupStorage: '{{detail}} Saves last only for this tab; export JSON to keep your work.',
  startupCanvas: 'Could not open artwork {{id}}: {{detail}} Check the recoverable drafts list.',
  missingCredentials:
    'This canvas link is missing its panel credentials. Reopen the Pixel Art Builder canvas.',
};

export default enMessages;
