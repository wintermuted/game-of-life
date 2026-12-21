/** The outcomes of an account board request that the catalog has a message for. */
const ACCOUNT_BOARD_MESSAGES = [
  'saved',
  'loaded',
  'listed',
  'deleted',
  'delete_unconfirmed',
  'notImported',
  'imported',
  'import_stopped',
  'import_conflict',
  'import_deleted',
  'local_unavailable',
  'unavailable',
  'invalid_board',
  'session_ended',
  'session_changed',
  'board_not_found',
  'revision_conflict',
  'request_too_large',
  'editor_changed',
] as const;

/** An outcome code with a message under `accountBoards` in the catalog. */
export type AccountBoardMessage = (typeof ACCOUNT_BOARD_MESSAGES)[number];

/**
 * Returns the catalog outcome for a code from the account board service.
 *
 * @param code - A success keyword or an error code, which the server may extend.
 * @returns The same code when the catalog has a message for it, otherwise `unavailable`.
 */
export function toAccountBoardMessage(code: string): AccountBoardMessage {
  return (ACCOUNT_BOARD_MESSAGES as readonly string[]).includes(code)
    ? (code as AccountBoardMessage)
    : 'unavailable';
}
