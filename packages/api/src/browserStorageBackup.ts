import { DEFAULT_RULES } from '@game-of-life/core';
import { getBrowserStorageMode } from './browserStorage';
import {
  BROWSER_DATA_KEYS,
  FAVORITE_BOARDS_KEY,
  FORK_ORIGINS_KEY,
  PROFILE_USER_KEY,
  RECENT_BOARDS_KEY,
  SAVED_BOARDS_KEY,
  SOCIAL_SEED_KEY,
  STORAGE_MODE_KEY,
  TEMPLATE_NAMES_KEY,
  type BrowserDataKey,
} from './browserStorageKeys';
import type {
  BrowserStorageMode,
  FavoriteBoardRecord,
  ForkOriginRecord,
  RecentBoardRecord,
  SavedBoardRecord,
  StoredProfileUser,
} from './browserStorageRecords';

/**
 * Everything the app keeps in browser storage for one storage mode, keyed by the storage key each
 * value is kept under. A key with nothing saved is left out.
 */
export interface BrowserStorageData {
  /** Which storage holds the rest of the data. */
  'gol.storage.mode': BrowserStorageMode;
  /** The user's custom board names, keyed by encoded grid. */
  'gol.storage.savedTemplateNames'?: Record<string, string>;
  /** The user's saved boards. */
  'gol.storage.savedBoards'?: SavedBoardRecord[];
  /** The boards the user opened recently, most recent first. */
  'gol.storage.recentBoards'?: RecentBoardRecord[];
  /** The boards users marked as favorites. */
  'gol.storage.favoriteBoards'?: FavoriteBoardRecord[];
  /** The boards forked boards were copied from. */
  'gol.storage.forkOrigins'?: ForkOriginRecord[];
  /** The local user profile. Fields that are left out use the default profile's. */
  'gol.storage.profileUser'?: Partial<StoredProfileUser>;
  /** `1` once the sample favorites and forks have been created. */
  'gol.storage.socialSeed.v1'?: string;
}

/** Returns whether a stored value has the type a field needs. */
type Check = (value: unknown) => boolean;

/** The fields of one kind of stored record, with the check each field's value must pass. */
interface RecordShape {
  /** The fields every record has. */
  required: Readonly<Record<string, Check>>;
  /** The fields a record may leave out or set to `null`. */
  optional: Readonly<Record<string, Check>>;
}

/** How one data key's value is read from storage or a backup. */
interface DataRule {
  /** Whether the value is kept as plain text rather than as JSON. */
  text?: boolean;
  /**
   * Returns the value as it's stored, with only the fields the app knows, or `undefined` if it
   * has the wrong type.
   *
   * @param value - The parsed value.
   * @param strict - Whether one record or field of the wrong type makes the whole value wrong.
   * Otherwise those records and fields are left out.
   */
  read(value: unknown, strict: boolean): unknown;
}

/** Returns whether a value is a JSON object, not an array or `null`. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns whether a value is text. */
const isText: Check = (value) => typeof value === 'string';
/** Returns whether a value is an encoded grid: text that isn't empty. */
const isHash: Check = (value) => typeof value === 'string' && value.length > 0;
/** Returns whether a value is a time in milliseconds since the Unix epoch: a finite number. */
const isTime: Check = (value) => typeof value === 'number' && Number.isFinite(value);
/** Returns whether a value is `true` or `false`. */
const isFlag: Check = (value) => typeof value === 'boolean';
/** Returns whether a value is a list of text. */
const isTextList: Check = (value) => Array.isArray(value) && value.every(isText);
/** Returns whether a value is a list of live neighbor counts: whole numbers from 0 to 8. */
const isNeighborCounts: Check = (value) =>
  Array.isArray(value) &&
  value.every((count) => Number.isInteger(count) && count >= 0 && count <= 8);

/**
 * Returns whether a value is a saved board's rules that the app can open: each rule it has is an
 * object whose fields have the types of the rule in {@link DEFAULT_RULES}, and any life-like
 * profile has birth and survival lists of neighbor counts. Rules it leaves out take their
 * defaults when the board opens, so a board saved before a rule existed still fits.
 */
const isRules: Check = (value) => {
  if (!isObject(value)) return false;
  const profile = value.lifeLikeProfile;
  if (
    profile !== undefined &&
    profile !== null &&
    !(isObject(profile) && isNeighborCounts(profile.birth) && isNeighborCounts(profile.survival))
  )
    return false;
  return Object.entries(DEFAULT_RULES).every(([key, defaults]) => {
    const rule = value[key];
    if (key === 'lifeLikeProfile' || rule === undefined || rule === null) return true;
    return (
      isObject(rule) &&
      Object.entries(defaults ?? {}).every(
        ([field, fallback]) => rule[field] === undefined || typeof rule[field] === typeof fallback,
      )
    );
  });
};

const SAVED_BOARD: RecordShape = {
  required: { hash: isHash, title: isText, updatedAt: isTime },
  optional: {
    boardId: isText,
    category: isText,
    description: isText,
    tags: isTextList,
    visibility: (value) => value === 'public' || value === 'private',
    rules: isRules,
    rulesLocked: isFlag,
  },
};

const RECENT_BOARD: RecordShape = {
  required: { hash: isHash, title: isText, openedAt: isTime },
  optional: { boardId: isText },
};

const FAVORITE_BOARD: RecordShape = {
  required: { hash: isHash, title: isText, favoritedAt: isTime },
  optional: { actorName: isText },
};

const FORK_ORIGIN: RecordShape = {
  required: {
    hash: isHash,
    parentHash: isHash,
    parentTitle: isText,
    parentSource: (value) => value === 'system' || value === 'user',
    createdAt: isTime,
  },
  optional: { parentCreatorName: isText, forkerName: isText, forkedPatternTitle: isText },
};

const PROFILE_USER: RecordShape = {
  required: {},
  optional: {
    name: isText,
    email: isText,
    memberSince: isText,
    timezone: isText,
    favoritePalette: isText,
    avatarInitials: isText,
  },
};

/** Returns whether a value is a record with every required field of a shape. */
function hasRequired(value: unknown, shape: RecordShape): value is Record<string, unknown> {
  return (
    isObject(value) && Object.entries(shape.required).every(([name, check]) => check(value[name]))
  );
}

/** Returns whether a value is a record with every required field and no wrong optional one. */
function fits(value: unknown, shape: RecordShape): value is Record<string, unknown> {
  return (
    hasRequired(value, shape) &&
    Object.entries(shape.optional).every(
      ([name, check]) => value[name] === undefined || value[name] === null || check(value[name]),
    )
  );
}

/** Returns a copy of a record with only the fields of its shape that hold a value of the right type. */
function knownFields(record: Record<string, unknown>, shape: RecordShape): Record<string, unknown> {
  const checks = { ...shape.required, ...shape.optional };
  return Object.fromEntries(
    Object.entries(checks)
      .filter(([name, check]) => check(record[name]))
      .map(([name]) => [name, record[name]]),
  );
}

/** Returns the rule for a list of records of one shape. */
function listRule(shape: RecordShape): DataRule {
  return {
    read(value, strict) {
      if (!Array.isArray(value)) return undefined;
      // Unless strict, a record keeps its readable fields when an optional one has the wrong type.
      const records = value.filter((record) =>
        strict ? fits(record, shape) : hasRequired(record, shape),
      );
      if (strict && records.length !== value.length) return undefined;
      return records.map((record) => knownFields(record, shape));
    },
  };
}

/** How each data key's value is read, by key. */
const DATA_RULES: Readonly<Record<BrowserDataKey, DataRule>> = {
  [TEMPLATE_NAMES_KEY]: {
    read(value, strict) {
      if (!isObject(value)) return undefined;
      const names = Object.entries(value).filter(([, name]) => isText(name));
      if (strict && names.length !== Object.keys(value).length) return undefined;
      return Object.fromEntries(names);
    },
  },
  [SAVED_BOARDS_KEY]: listRule(SAVED_BOARD),
  [RECENT_BOARDS_KEY]: listRule(RECENT_BOARD),
  [FAVORITE_BOARDS_KEY]: listRule(FAVORITE_BOARD),
  [FORK_ORIGINS_KEY]: listRule(FORK_ORIGIN),
  [PROFILE_USER_KEY]: {
    read(value, strict) {
      if (!isObject(value) || (strict && !fits(value, PROFILE_USER))) return undefined;
      return knownFields(value, PROFILE_USER);
    },
  },
  [SOCIAL_SEED_KEY]: { text: true, read: (value) => (isText(value) ? value : undefined) },
};

/** Returns whether `window`, `localStorage` and `sessionStorage` are available. */
function canUseStorage(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.localStorage !== 'undefined' &&
    typeof window.sessionStorage !== 'undefined'
  );
}

/** Returns parsed JSON, or `undefined` if the text isn't JSON. */
function parseJSON(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Returns everything the app keeps in browser storage for the active storage mode, for a backup.
 *
 * Leaves out keys with nothing saved, and records and fields the app can't read, so the result
 * always passes {@link parseBrowserStorageData}. Holds only the storage mode when browser storage is
 * unavailable.
 */
export function readBrowserStorageData(): BrowserStorageData {
  const mode = getBrowserStorageMode();
  const data: Record<string, unknown> = { [STORAGE_MODE_KEY]: mode };
  if (!canUseStorage()) return data as unknown as BrowserStorageData;

  const storage = mode === 'session' ? window.sessionStorage : window.localStorage;
  for (const key of BROWSER_DATA_KEYS) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    const rule = DATA_RULES[key];
    const value = rule.read(rule.text ? raw : parseJSON(raw), false);
    if (value !== undefined) data[key] = value;
  }
  return data as unknown as BrowserStorageData;
}

/**
 * Returns the browser data in a backup, with only the keys and fields the app keeps.
 *
 * @param value - The backup's data, parsed from JSON. Keys the app doesn't keep in browser storage
 * are ignored.
 * @returns The data, or `null` if the storage mode is missing or any value, record or field has the
 * wrong type.
 */
export function parseBrowserStorageData(value: unknown): BrowserStorageData | null {
  if (!isObject(value)) return null;
  const mode = value[STORAGE_MODE_KEY];
  if (mode !== 'local' && mode !== 'session') return null;

  const data: Record<string, unknown> = { [STORAGE_MODE_KEY]: mode };
  for (const key of BROWSER_DATA_KEYS) {
    if (value[key] === undefined) continue;
    const read = DATA_RULES[key].read(value[key], true);
    if (read === undefined) return null;
    data[key] = read;
  }
  return data as unknown as BrowserStorageData;
}

/**
 * Replaces everything the app keeps in browser storage with `data`.
 *
 * Saves the storage mode, removes the app's data from both `localStorage` and `sessionStorage`, and
 * writes `data` to the storage its mode picks, so data the backup doesn't have is gone afterwards.
 * Changes nothing if a write fails.
 *
 * @param data - The data to keep from now on.
 * @param settings - Other `localStorage` keys to replace in the same step, such as the theme, each
 * with its new value, or `null` to remove it.
 * @throws `Error` if browser storage is unavailable, and rethrows the error of a write that fails,
 * such as one over the storage quota, after putting back what was stored before.
 */
export function replaceBrowserStorageData(
  data: BrowserStorageData,
  settings: Readonly<Record<string, string | null>> = {},
): void {
  if (!canUseStorage()) throw new Error('Browser storage is unavailable.');
  const local = window.localStorage;
  const session = window.sessionStorage;
  const entries: [Storage, string][] = [
    [local, STORAGE_MODE_KEY],
    ...BROWSER_DATA_KEYS.flatMap((key): [Storage, string][] => [
      [local, key],
      [session, key],
    ]),
    ...Object.keys(settings).map((key): [Storage, string] => [local, key]),
  ];
  const before = entries.map(([storage, key]) => storage.getItem(key));

  try {
    for (const key of BROWSER_DATA_KEYS) {
      local.removeItem(key);
      session.removeItem(key);
    }
    local.setItem(STORAGE_MODE_KEY, data[STORAGE_MODE_KEY]);
    const target = data[STORAGE_MODE_KEY] === 'session' ? session : local;
    for (const key of BROWSER_DATA_KEYS) {
      const value = data[key];
      if (value === undefined) continue;
      target.setItem(key, DATA_RULES[key].text ? String(value) : JSON.stringify(value));
    }
    for (const [key, value] of Object.entries(settings)) {
      if (value === null) local.removeItem(key);
      else local.setItem(key, value);
    }
  } catch (error) {
    // Everything is removed before anything is put back, so the old values fit again. One failed
    // write doesn't stop the rest from being put back.
    for (const [storage, key] of entries) storage.removeItem(key);
    entries.forEach(([storage, key], index) => {
      const value = before[index];
      try {
        if (value !== null) storage.setItem(key, value);
      } catch {
        // Keep putting back the others.
      }
    });
    throw error;
  }
}
