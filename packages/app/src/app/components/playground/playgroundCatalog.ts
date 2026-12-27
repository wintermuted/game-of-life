import { patterns } from '@game-of-life/core';
import { encodeGridToBase64 } from '@game-of-life/util';
import { PlayPatternMetadata } from './playgroundTypes';
import { seededUserPatterns } from '../../data/socialPatternCatalog';
const seededUserPatternMetadata: PlayPatternMetadata[] = seededUserPatterns.map(
  ({ grid, ...metadata }) => ({ ...metadata, hash: encodeGridToBase64(grid) }),
);
/**
 * Metadata for the built-in system patterns and seeded user patterns, keyed by
 * the base64-encoded grid hash.  System pattern favorite and fork counts are
 * placeholders derived from the pattern's cell count.
 */
export const knownPatternMetadataByHash: Record<string, PlayPatternMetadata> = (() => {
  const map: Record<string, PlayPatternMetadata> = {};

  for (const pattern of patterns) {
    const hash = encodeGridToBase64(pattern.grid);
    map[hash] = {
      hash,
      name: pattern.name,
      category: pattern.category,
      source: 'system',
      favoriteCount: Math.max(4, Math.floor(Object.keys(pattern.grid).length / 2) + 6),
      forkCount: Math.max(2, Math.floor(Object.keys(pattern.grid).length / 3) + 3),
      tags: pattern.tags,
      description: pattern.description,
      referenceUrl: pattern.referenceUrl,
    };
  }

  for (const pattern of seededUserPatternMetadata) {
    map[pattern.hash] = {
      hash: pattern.hash,
      name: pattern.name,
      category: pattern.category,
      source: pattern.source,
      creatorName: pattern.creatorName,
      favoriteCount: pattern.favoriteCount,
      forkCount: pattern.forkCount,
    };
  }

  return map;
})();

/**
 * Returns whether the author Play shows for a board is a person's name, which isn't translated,
 * rather than a label such as "System" or "User".
 * @param pattern - The board's catalog details, if it matches a known pattern or fork.
 * @param isUnsavedDraftBoard - Whether the board is a draft, which the profile's owner made.
 */
export function isAuthorName(
  pattern: PlayPatternMetadata | undefined,
  isUnsavedDraftBoard: boolean,
): boolean {
  return pattern
    ? pattern.source !== 'system' && Boolean(pattern.creatorName)
    : isUnsavedDraftBoard;
}
