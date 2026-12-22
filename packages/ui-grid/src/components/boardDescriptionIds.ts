/**
 * Returns the `aria-describedby` value for a board whose screen-reader text a `BoardDescription`
 * renders with the same `id` prefix.
 */
export function getDescriptionIds(id: string): string {
  return `${id}-summary ${id}-cursor ${id}-keys`;
}
