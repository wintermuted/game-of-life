import { GameRules } from '@game-of-life/core';

/**
 * Where browser data is kept: `local` keeps it in `localStorage` across visits, and `session`
 * keeps it in `sessionStorage` until the tab closes.
 */
export type BrowserStorageMode = 'local' | 'session';

/** A board the user saved in browser storage. */
export interface SavedBoardRecord {
  /** The board's grid, encoded with `encodeGridToBase64`. */
  hash: string;
  /** The board's ID. When omitted or blank, `hash` is used. */
  boardId?: string;
  /** The board's title. */
  title: string;
  /** The board's catalog category. When omitted, it has none. */
  category?: string;
  /** A description of the board. When omitted, it has none. */
  description?: string;
  /** Unique, non-blank labels for the board. When omitted, it has none. */
  tags?: string[];
  /** Who can see the board. Anything but `public` is treated as `private`. */
  visibility?: 'public' | 'private';
  /** The rules saved with the board. When omitted, none are saved. */
  rules?: GameRules;
  /** Whether the board's rules are locked against changes. Defaults to `true`. */
  rulesLocked?: boolean;
  /** When the board was last saved, in milliseconds since the Unix epoch. */
  updatedAt: number;
}

/** A board the user opened recently. */
export interface RecentBoardRecord {
  /** The board's grid, encoded with `encodeGridToBase64`. */
  hash: string;
  /** The board's ID. When omitted or blank, `hash` is used. */
  boardId?: string;
  /** The board's title. */
  title: string;
  /** When the board was opened, in milliseconds since the Unix epoch. */
  openedAt: number;
}

/** A board that a user marked as a favorite. */
export interface FavoriteBoardRecord {
  /** The board's grid, encoded with `encodeGridToBase64`. */
  hash: string;
  /** The board's title. */
  title: string;
  /** When the board was favorited, in milliseconds since the Unix epoch. */
  favoritedAt: number;
  /** The name of the user who favorited the board. Defaults to the default profile name. */
  actorName?: string;
}

/** The board a forked board was copied from. */
export interface ForkOriginRecord {
  /** The forked board's grid, encoded with `encodeGridToBase64`. */
  hash: string;
  /** The parent board's encoded grid. */
  parentHash: string;
  /** The parent board's title. */
  parentTitle: string;
  /** Whether the parent is a built-in (`system`) or user-made (`user`) pattern. */
  parentSource: 'system' | 'user';
  /** The name of the parent's creator. When omitted, it is unknown. */
  parentCreatorName?: string;
  /** The name of the user who made the fork. Defaults to the default profile name. */
  forkerName?: string;
  /** The fork's title. When omitted, it has none of its own. */
  forkedPatternTitle?: string;
  /** When the fork was made, in milliseconds since the Unix epoch. */
  createdAt: number;
}

/** A catalog pattern that sample favorites and forks can be created for. */
export interface SeedCatalogPattern {
  /** The pattern's grid, encoded with `encodeGridToBase64`. */
  hash: string;
  /** The pattern's title. */
  title: string;
  /** Whether the pattern is built in (`system`) or user-made (`user`). */
  source: 'system' | 'user';
  /** The name of the pattern's creator. When omitted, it is unknown. */
  creatorName?: string;
}

/** The local user profile kept in browser storage. */
export interface StoredProfileUser {
  /** The user's display name. */
  name: string;
  /** The user's email address. */
  email: string;
  /** When the user joined, as display text such as `April 2026`. */
  memberSince: string;
  /** The user's IANA time zone, such as `America/Los_Angeles`. */
  timezone: string;
  /** The display name of the user's favorite color palette. */
  favoritePalette: string;
  /** The initials shown in the user's avatar. */
  avatarInitials: string;
}

/** The user profile used for any fields that are not stored. */
export const defaultProfileUser: StoredProfileUser = {
  name: 'James Nyeholt',
  email: 'james@example.com',
  memberSince: 'April 2026',
  timezone: 'America/Los_Angeles',
  favoritePalette: 'Classic Green',
  avatarInitials: 'JN',
};

/** Returns a trimmed user name, or the default profile name if it is omitted or blank. */
export function normalizeActorName(actorName?: string): string {
  const normalized = actorName?.trim();
  return normalized && normalized.length > 0 ? normalized : defaultProfileUser.name;
}

/** Returns a trimmed board ID, or `hash` if the ID is omitted or blank. */
export function normalizeBoardId(boardId: string | undefined, hash: string): string {
  const normalized = boardId?.trim();
  return normalized && normalized.length > 0 ? normalized : hash;
}

/**
 * Returns a copy of a saved board with trimmed text, unique non-blank tags and defaults for the ID,
 * visibility and rule lock.
 */
export function sanitizeSavedBoardRecord(record: SavedBoardRecord): SavedBoardRecord {
  const normalizedCategory = record.category?.trim();
  const normalizedDescription = record.description?.trim();
  const normalizedTags = Array.isArray(record.tags)
    ? Array.from(new Set(record.tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0)))
    : undefined;
  return {
    ...record,
    boardId: normalizeBoardId(record.boardId, record.hash),
    title: record.title.trim(),
    category: normalizedCategory && normalizedCategory.length > 0 ? normalizedCategory : undefined,
    description:
      normalizedDescription && normalizedDescription.length > 0 ? normalizedDescription : undefined,
    tags: normalizedTags && normalizedTags.length > 0 ? normalizedTags : undefined,
    visibility: record.visibility === 'public' ? 'public' : 'private',
    rules: record.rules,
    rulesLocked: record.rulesLocked ?? true,
  };
}

/** Returns a copy of a recent board with a trimmed title and a default ID. */
export function sanitizeRecentBoardRecord(record: RecentBoardRecord): RecentBoardRecord {
  return {
    ...record,
    boardId: normalizeBoardId(record.boardId, record.hash),
    title: record.title.trim(),
  };
}

/** Returns a copy of a fork record with trimmed titles and a default forker name. */
export function sanitizeForkRecord(record: ForkOriginRecord): ForkOriginRecord {
  return {
    ...record,
    parentTitle: record.parentTitle.trim(),
    forkerName: normalizeActorName(record.forkerName),
    forkedPatternTitle: record.forkedPatternTitle?.trim() || undefined,
  };
}
