import { GameRules, LifeGrid } from '@game-of-life/core';
import { decodeBase64ToGrid } from '@game-of-life/util';
import {
  defaultProfileUser,
  normalizeActorName,
  normalizeBoardId,
  sanitizeForkRecord,
  sanitizeRecentBoardRecord,
  sanitizeSavedBoardRecord,
} from './browserStorageRecords';
import type {
  BrowserStorageMode,
  FavoriteBoardRecord,
  ForkOriginRecord,
  RecentBoardRecord,
  SavedBoardRecord,
  SeedCatalogPattern,
  StoredProfileUser,
} from './browserStorageRecords';

const STORAGE_MODE_KEY = 'gol.storage.mode';
const STORAGE_PREFIX = 'gol.storage.';
const TEMPLATE_NAMES_KEY = `${STORAGE_PREFIX}savedTemplateNames`;
const SAVED_BOARDS_KEY = `${STORAGE_PREFIX}savedBoards`;
const RECENT_BOARDS_KEY = `${STORAGE_PREFIX}recentBoards`;
const FAVORITE_BOARDS_KEY = `${STORAGE_PREFIX}favoriteBoards`;
const FORK_ORIGINS_KEY = `${STORAGE_PREFIX}forkOrigins`;
const PROFILE_USER_KEY = `${STORAGE_PREFIX}profileUser`;
const SOCIAL_SEED_KEY = `${STORAGE_PREFIX}socialSeed.v1`;

const MAX_RECENT_BOARDS = 12;
const DUMMY_SOCIAL_USERS = ['James Nyeholt', 'Anika Shah', 'Leo Martinez'];

/** Returns whether `window`, `localStorage` and `sessionStorage` are available. */
function canUseStorage(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.localStorage !== 'undefined' &&
    typeof window.sessionStorage !== 'undefined'
  );
}

/** Returns the storage for a mode, or `null` if browser storage is unavailable. */
function getStorageByMode(mode: BrowserStorageMode): Storage | null {
  if (!canUseStorage()) return null;
  return mode === 'session' ? window.sessionStorage : window.localStorage;
}

/** Returns the parsed JSON at a key, or `fallback` if it is missing, empty or invalid. */
function readJSON<T>(storage: Storage | null, key: string, fallback: T): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Writes a value as JSON to a key. Does nothing when `storage` is `null`. */
function writeJSON<T>(storage: Storage | null, key: string, value: T): void {
  if (!storage) return;
  storage.setItem(key, JSON.stringify(value));
}

/** Returns the storage mode saved in `localStorage`, or `local` if none is saved. */
function getModeFromLocalStorage(): BrowserStorageMode {
  if (!canUseStorage()) return 'local';

  const raw = window.localStorage.getItem(STORAGE_MODE_KEY);
  return raw === 'session' ? 'session' : 'local';
}

/** Returns the current storage mode. Defaults to `local`. */
export function getBrowserStorageMode(): BrowserStorageMode {
  return getModeFromLocalStorage();
}

/**
 * Switches the storage mode and saves the choice in `localStorage`.
 *
 * When the mode changes, copies the stored data to the new storage. The old storage keeps its copy.
 * Does nothing when browser storage is unavailable.
 */
export function setBrowserStorageMode(nextMode: BrowserStorageMode): void {
  if (!canUseStorage()) return;

  const previousMode = getModeFromLocalStorage();
  if (previousMode !== nextMode) {
    const previousStorage = getStorageByMode(previousMode);
    const nextStorage = getStorageByMode(nextMode);

    if (previousStorage && nextStorage) {
      const keysToMigrate = [
        TEMPLATE_NAMES_KEY,
        SAVED_BOARDS_KEY,
        RECENT_BOARDS_KEY,
        FAVORITE_BOARDS_KEY,
        FORK_ORIGINS_KEY,
        PROFILE_USER_KEY,
        SOCIAL_SEED_KEY,
      ];
      for (const key of keysToMigrate) {
        const raw = previousStorage.getItem(key);
        if (raw !== null) {
          nextStorage.setItem(key, raw);
        }
      }
    }
  }

  window.localStorage.setItem(STORAGE_MODE_KEY, nextMode);
}

/** Returns the storage for the current mode, or `null` if browser storage is unavailable. */
function getActiveStorage(): Storage | null {
  return getStorageByMode(getModeFromLocalStorage());
}

/** Returns the user's custom board names, keyed by encoded grid. */
export function getSavedTemplateNames(): Record<string, string> {
  return readJSON<Record<string, string>>(getActiveStorage(), TEMPLATE_NAMES_KEY, {});
}

/** Replaces the user's custom board names, keyed by encoded grid. */
export function setSavedTemplateNames(next: Record<string, string>): void {
  writeJSON(getActiveStorage(), TEMPLATE_NAMES_KEY, next);
}

/** Returns the user's saved boards, cleaned up, in stored order. */
export function getSavedBoards(): SavedBoardRecord[] {
  const records = readJSON<SavedBoardRecord[]>(getActiveStorage(), SAVED_BOARDS_KEY, []);
  return records.map((record) => sanitizeSavedBoardRecord(record));
}

/** Replaces the user's saved boards, cleaning each one up first. */
export function setSavedBoards(next: SavedBoardRecord[]): void {
  writeJSON(
    getActiveStorage(),
    SAVED_BOARDS_KEY,
    next.map((record) => sanitizeSavedBoardRecord(record)),
  );
}

/**
 * Adds or updates a saved board, matched by board ID, and sorts saved boards newest first.
 *
 * Omitted or blank details keep the board's existing values. Does nothing if `hash` or the
 * trimmed `title` is empty.
 *
 * @param hash - The board's encoded grid.
 * @param title - The board's title. It is trimmed.
 * @param boardId - The board's ID. Defaults to `hash`.
 * @param category - The board's category. When omitted or blank, keeps the existing one.
 * @param description - The board's description. When omitted or blank, keeps the existing one.
 * @param visibility - Who can see the board. When omitted, keeps the existing value, or `private`.
 * @param tags - The board's tags. When omitted, keeps the existing tags.
 * @param rules - The board's rules. When omitted, keeps the existing rules.
 * @param rulesLocked - Whether the rules are locked. When omitted, keeps the existing value, or
 * `true`.
 */
export function upsertSavedBoard(
  hash: string,
  title: string,
  boardId = hash,
  category?: string,
  description?: string,
  visibility?: 'public' | 'private',
  tags?: string[],
  rules?: GameRules,
  rulesLocked?: boolean,
): void {
  const normalizedTitle = title.trim();
  if (!hash || !normalizedTitle) return;

  const current = getSavedBoards();
  const normalizedBoardId = normalizeBoardId(boardId, hash);
  const index = current.findIndex(
    (item) => normalizeBoardId(item.boardId, item.hash) === normalizedBoardId,
  );
  const normalizedCategory = category?.trim();
  const normalizedDescription = description?.trim();
  const existingCategory = index >= 0 ? current[index].category : undefined;
  const existingDescription = index >= 0 ? current[index].description : undefined;
  const existingTags = index >= 0 ? current[index].tags : undefined;
  const existingVisibility = index >= 0 ? current[index].visibility : undefined;
  const existingRules = index >= 0 ? current[index].rules : undefined;
  const existingRulesLocked = index >= 0 ? current[index].rulesLocked : undefined;
  const normalizedTags = Array.isArray(tags)
    ? Array.from(new Set(tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0)))
    : undefined;
  const updated: SavedBoardRecord = {
    hash,
    boardId: normalizedBoardId,
    title: normalizedTitle,
    category:
      normalizedCategory && normalizedCategory.length > 0 ? normalizedCategory : existingCategory,
    description:
      normalizedDescription && normalizedDescription.length > 0
        ? normalizedDescription
        : existingDescription,
    tags: normalizedTags !== undefined ? normalizedTags : existingTags,
    visibility: visibility ?? existingVisibility ?? 'private',
    rules: rules ?? existingRules,
    rulesLocked: rulesLocked ?? existingRulesLocked ?? true,
    updatedAt: Date.now(),
  };

  if (index >= 0) {
    current[index] = updated;
  } else {
    current.push(updated);
  }

  current.sort((a, b) => b.updatedAt - a.updatedAt);
  setSavedBoards(current);
}

/** Returns the user's recent boards, cleaned up, in stored order (most recent first). */
export function getRecentBoards(): RecentBoardRecord[] {
  const records = readJSON<RecentBoardRecord[]>(getActiveStorage(), RECENT_BOARDS_KEY, []);
  return records.map((record) => sanitizeRecentBoardRecord(record));
}

/** Replaces the user's recent boards, cleaning each one up first. */
export function setRecentBoards(next: RecentBoardRecord[]): void {
  writeJSON(
    getActiveStorage(),
    RECENT_BOARDS_KEY,
    next.map((record) => sanitizeRecentBoardRecord(record)),
  );
}

/**
 * Moves a board to the front of the recent boards, keeping at most 12.
 *
 * Does nothing if `hash` or the trimmed `title` is empty.
 *
 * @param hash - The board's encoded grid.
 * @param title - The board's title. It is trimmed.
 * @param boardId - The board's ID, used to remove its earlier entry. Defaults to `hash`.
 */
export function trackRecentBoard(hash: string, title: string, boardId = hash): void {
  const normalizedTitle = title.trim();
  if (!hash || !normalizedTitle) return;

  const normalizedBoardId = normalizeBoardId(boardId, hash);
  const existing = getRecentBoards().filter(
    (item) => normalizeBoardId(item.boardId, item.hash) !== normalizedBoardId,
  );
  existing.unshift({
    hash,
    boardId: normalizedBoardId,
    title: normalizedTitle,
    openedAt: Date.now(),
  });
  setRecentBoards(existing.slice(0, MAX_RECENT_BOARDS));
}

/** Returns all users' favorite boards, with a default name for any missing user name. */
export function getFavoriteBoards(): FavoriteBoardRecord[] {
  const records = readJSON<FavoriteBoardRecord[]>(getActiveStorage(), FAVORITE_BOARDS_KEY, []);
  return records.map((record) => ({
    ...record,
    actorName: normalizeActorName(record.actorName),
  }));
}

/** Replaces all users' favorite boards. */
export function setFavoriteBoards(next: FavoriteBoardRecord[]): void {
  writeJSON(
    getActiveStorage(),
    FAVORITE_BOARDS_KEY,
    next.map((record) => ({
      ...record,
      actorName: normalizeActorName(record.actorName),
    })),
  );
}

/**
 * Returns whether a user has favorited a board.
 *
 * @param hash - The board's encoded grid.
 * @param actorName - The user's name. Defaults to the stored profile's name.
 */
export function isBoardFavorited(hash: string, actorName = getStoredProfileUser().name): boolean {
  const normalizedActor = normalizeActorName(actorName);
  return getFavoriteBoards().some(
    (entry) => entry.hash === hash && normalizeActorName(entry.actorName) === normalizedActor,
  );
}

/**
 * Adds a board to a user's favorites, or removes it if it is already there.
 *
 * @param hash - The board's encoded grid.
 * @param title - The board's title. It is trimmed.
 * @param actorName - The user's name. Defaults to the stored profile's name.
 * @returns `true` if the board is now a favorite, or `false` if it was removed or if `hash` or the
 * trimmed `title` is empty.
 */
export function toggleFavoriteBoard(
  hash: string,
  title: string,
  actorName = getStoredProfileUser().name,
): boolean {
  const normalizedTitle = title.trim();
  const normalizedActor = normalizeActorName(actorName);
  if (!hash || !normalizedTitle) return false;

  const existing = getFavoriteBoards();
  const found = existing.find(
    (entry) => entry.hash === hash && normalizeActorName(entry.actorName) === normalizedActor,
  );
  if (found) {
    setFavoriteBoards(
      existing.filter(
        (entry) =>
          !(entry.hash === hash && normalizeActorName(entry.actorName) === normalizedActor),
      ),
    );
    return false;
  }

  setFavoriteBoards([
    {
      hash,
      title: normalizedTitle,
      favoritedAt: Date.now(),
      actorName: normalizedActor,
    },
    ...existing,
  ]);
  return true;
}

/** Returns the recorded fork origins, cleaned up, in stored order. */
export function getForkOrigins(): ForkOriginRecord[] {
  const records = readJSON<ForkOriginRecord[]>(getActiveStorage(), FORK_ORIGINS_KEY, []);
  return records.map((record) => sanitizeForkRecord(record));
}

/** Replaces the recorded fork origins, cleaning each one up first. */
export function setForkOrigins(next: ForkOriginRecord[]): void {
  writeJSON(
    getActiveStorage(),
    FORK_ORIGINS_KEY,
    next.map((record) => sanitizeForkRecord(record)),
  );
}

/** Returns the fork origin of a board by its encoded grid, or `null` if it has none. */
export function getForkOrigin(hash: string): ForkOriginRecord | null {
  return getForkOrigins().find((entry) => entry.hash === hash) ?? null;
}

/**
 * Records where a forked board came from, replacing any earlier record for it and putting it first.
 *
 * Does nothing if `hash` or `origin.parentHash` is empty or `origin.parentTitle` is blank.
 *
 * @param hash - The forked board's encoded grid.
 * @param origin - The parent board's details. `createdAt` is set to the current time.
 */
export function upsertForkOrigin(
  hash: string,
  origin: Omit<ForkOriginRecord, 'hash' | 'createdAt'>,
): void {
  if (!hash || !origin.parentHash || !origin.parentTitle.trim()) return;

  const current = getForkOrigins().filter((entry) => entry.hash !== hash);
  current.unshift({
    hash,
    parentHash: origin.parentHash,
    parentTitle: origin.parentTitle.trim(),
    parentSource: origin.parentSource,
    parentCreatorName: origin.parentCreatorName,
    forkerName: normalizeActorName(origin.forkerName),
    forkedPatternTitle: origin.forkedPatternTitle?.trim() || undefined,
    createdAt: Date.now(),
  });
  setForkOrigins(current);
}

/**
 * Fills browser storage with sample favorites and forks for up to six catalog patterns, once.
 *
 * User patterns come first, then built-in ones, each sorted by title. Seeding is skipped and marked
 * done if any favorites or forks already exist. Does nothing if `catalog` is empty, storage is
 * unavailable or seeding is already done.
 */
export function ensureSeededSocialData(catalog: SeedCatalogPattern[]): void {
  const storage = getActiveStorage();
  if (!storage || catalog.length === 0) return;
  if (storage.getItem(SOCIAL_SEED_KEY) === '1') return;

  const favorites = getFavoriteBoards();
  const forks = getForkOrigins();
  if (favorites.length > 0 || forks.length > 0) {
    storage.setItem(SOCIAL_SEED_KEY, '1');
    return;
  }

  const sortedCatalog = [...catalog].sort((left, right) => {
    if (left.source === right.source) return left.title.localeCompare(right.title);
    return left.source === 'user' ? -1 : 1;
  });
  const targets = sortedCatalog.slice(0, Math.min(6, sortedCatalog.length));
  const seededAt = Date.now();

  const seededFavorites: FavoriteBoardRecord[] = [];
  const seededForks: ForkOriginRecord[] = [];

  targets.forEach((pattern, index) => {
    const primaryUser = DUMMY_SOCIAL_USERS[index % DUMMY_SOCIAL_USERS.length];
    const secondaryUser = DUMMY_SOCIAL_USERS[(index + 1) % DUMMY_SOCIAL_USERS.length];

    seededFavorites.push(
      {
        hash: pattern.hash,
        title: pattern.title,
        favoritedAt: seededAt - index * 60000,
        actorName: primaryUser,
      },
      {
        hash: pattern.hash,
        title: pattern.title,
        favoritedAt: seededAt - (index * 60000 + 30000),
        actorName: secondaryUser,
      },
    );

    if (index < targets.length - 1) {
      const forkerName = DUMMY_SOCIAL_USERS[(index + 2) % DUMMY_SOCIAL_USERS.length];
      seededForks.push({
        hash: `seed-fork-${index}-${pattern.hash.slice(0, 8)}`,
        parentHash: pattern.hash,
        parentTitle: pattern.title,
        parentSource: pattern.source,
        parentCreatorName: pattern.creatorName,
        forkerName,
        forkedPatternTitle: `${pattern.title} Remix`,
        createdAt: seededAt - index * 45000,
      });
    }
  });

  setFavoriteBoards(seededFavorites);
  setForkOrigins(seededForks);
  storage.setItem(SOCIAL_SEED_KEY, '1');
}

/** Returns the stored user profile, with default values for any missing fields. */
export function getStoredProfileUser(): StoredProfileUser {
  return {
    ...defaultProfileUser,
    ...readJSON<Partial<StoredProfileUser>>(getActiveStorage(), PROFILE_USER_KEY, {}),
  };
}

/** Updates the stored user profile with the given fields, keeping the others. */
export function setStoredProfileUser(next: Partial<StoredProfileUser>): void {
  const current = getStoredProfileUser();
  writeJSON(getActiveStorage(), PROFILE_USER_KEY, {
    ...current,
    ...next,
  });
}

/** Removes all of this app's data from the current storage, except the storage mode setting. */
export function clearActiveBrowserStorageData(): void {
  const storage = getActiveStorage();
  if (!storage) return;

  storage.removeItem(TEMPLATE_NAMES_KEY);
  storage.removeItem(SAVED_BOARDS_KEY);
  storage.removeItem(RECENT_BOARDS_KEY);
  storage.removeItem(FAVORITE_BOARDS_KEY);
  storage.removeItem(FORK_ORIGINS_KEY);
  storage.removeItem(PROFILE_USER_KEY);
  storage.removeItem(SOCIAL_SEED_KEY);
}

/** Decodes a board's encoded grid, or returns `null` if it is invalid. */
export function hashToGrid(hash: string): LifeGrid | null {
  return decodeBase64ToGrid(hash);
}
