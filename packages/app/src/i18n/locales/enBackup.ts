/** The English text of the Settings page's backup and restore section. */
export default {
  title: 'Back up and restore',
  description:
    'Save everything this app keeps in this browser to a file: your saved, recent and favorite boards, board names, fork history, profile, storage mode, theme and language. Restore the file in another browser or on another site to carry on where you left off. The file stays on your device; nothing is uploaded.',
  backUp: 'Back up all data',
  restore: 'Restore from backup',
  chooseFile: 'Backup file to restore',
  reviewTitle: 'Restore this backup?',
  reviewDate: 'This backup is from {{date}}. It holds:',
  savedBoards_one: '{{count, number}} saved board',
  savedBoards_other: '{{count, number}} saved boards',
  recentBoards_one: '{{count, number}} recent board',
  recentBoards_other: '{{count, number}} recent boards',
  favoriteBoards_one: '{{count, number}} favorite',
  favoriteBoards_other: '{{count, number}} favorites',
  forkOrigins_one: '{{count, number}} fork record',
  forkOrigins_other: '{{count, number}} fork records',
  boardNames_one: '{{count, number}} board name',
  boardNames_other: '{{count, number}} board names',
  preferences: 'Your profile, storage mode, theme and language',
  reviewWarning:
    'Restoring replaces everything this app keeps in this browser, in both local and session storage. This cannot be undone.',
  replace: 'Replace my data',
  cancel: 'Cancel',
  downloaded: 'Backup downloaded as <value>{{file}}</value>',
  restored: 'Backup restored',
  canceled: 'Restore canceled. Nothing was changed.',
  problems: {
    malformed: 'This file is not a Game of Life backup, or it is damaged. Nothing was changed.',
    otherApp:
      'This file is a backup from <value>{{app}}</value>, not Game of Life. Nothing was changed.',
    newerSchema:
      'This backup uses a newer format than this version of Game of Life can read. Nothing was changed.',
    restoreFailed:
      'The backup could not be restored, so nothing was changed. Your browser may be out of storage space.',
  },
};
