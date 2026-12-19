/**
 * Returns the tags that add information: trimmed-empty tags, duplicates and
 * tags that repeat one of `metadataValues` are dropped. Tags are compared by
 * their lowercase letters and digits only.
 *
 * @param tags - The tags to filter. Kept in order and not trimmed.
 * @param metadataValues - Values the pattern already shows, such as its
 * category or ruleset.
 */
export function getDescriptiveTags(tags: string[], metadataValues: string[]): string[] {
  const normalize = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  const excludedValues = new Set(metadataValues.map(normalize).filter(Boolean));
  const seenTags = new Set<string>();

  return tags.filter((tag) => {
    const normalizedTag = normalize(tag.trim());
    if (!normalizedTag || excludedValues.has(normalizedTag) || seenTags.has(normalizedTag)) {
      return false;
    }

    seenTags.add(normalizedTag);
    return true;
  });
}
