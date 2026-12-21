import type { TFunction } from 'i18next';

/** The play counts both GIF export and animated artwork offer; `0` loops forever. */
const PLAY_VALUES: readonly number[] = [0, 1, 2, 3, 5];

/** A play count and its label in the reader's language. */
export interface PlayOption {
  /** The play count; `0` loops forever. */
  value: number;
  /** The label, such as `Forever`, `Once` or `3 times`. */
  label: string;
}

/**
 * Returns the label for a play count in the reader's language.
 *
 * @param t - The translate function for the active language.
 * @param plays - The play count; `0` loops forever.
 */
function playLabel(t: TFunction, plays: number): string {
  if (plays === 0) return t('plays.forever');
  if (plays === 1) return t('plays.once');
  return t('plays.times', { count: plays });
}

/**
 * Returns the play-count choices for GIF export and animated artwork, plus `plays` at the end
 * when it is not a preset, so a count an artwork already has stays selectable.
 *
 * @param t - The translate function for the active language.
 * @param plays - An extra play count to keep selectable. Defaults to none.
 */
export function playOptionsFor(t: TFunction, plays?: number): readonly PlayOption[] {
  const values =
    plays === undefined || PLAY_VALUES.includes(plays) ? PLAY_VALUES : [...PLAY_VALUES, plays];
  return values.map((value) => ({ value, label: playLabel(t, value) }));
}
