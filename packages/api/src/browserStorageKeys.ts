/** The `localStorage` key of the storage mode. It's always kept in `localStorage`. */
export const STORAGE_MODE_KEY = 'gol.storage.mode';
/** The key of the user's custom board names, keyed by encoded grid. */
export const TEMPLATE_NAMES_KEY = 'gol.storage.savedTemplateNames';
/** The key of the user's saved boards. */
export const SAVED_BOARDS_KEY = 'gol.storage.savedBoards';
/** The key of the boards the user opened recently. */
export const RECENT_BOARDS_KEY = 'gol.storage.recentBoards';
/** The key of the boards users marked as favorites. */
export const FAVORITE_BOARDS_KEY = 'gol.storage.favoriteBoards';
/** The key of the boards forked boards were copied from. */
export const FORK_ORIGINS_KEY = 'gol.storage.forkOrigins';
/** The key of the local user profile. */
export const PROFILE_USER_KEY = 'gol.storage.profileUser';
/** The key that holds `1` once the sample favorites and forks have been created. */
export const SOCIAL_SEED_KEY = 'gol.storage.socialSeed.v1';

/** The keys of the data kept in the storage that the storage mode picks. */
export const BROWSER_DATA_KEYS = [
  TEMPLATE_NAMES_KEY,
  SAVED_BOARDS_KEY,
  RECENT_BOARDS_KEY,
  FAVORITE_BOARDS_KEY,
  FORK_ORIGINS_KEY,
  PROFILE_USER_KEY,
  SOCIAL_SEED_KEY,
] as const;

/** A key of the data kept in the storage that the storage mode picks. */
export type BrowserDataKey = (typeof BROWSER_DATA_KEYS)[number];
