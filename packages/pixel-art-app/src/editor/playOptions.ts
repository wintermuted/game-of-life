/** The shared play-count choices for GIF export and animated artwork; `0` loops forever. */
export const PLAY_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 0, label: 'Forever' },
  { value: 1, label: 'Once' },
  { value: 2, label: '2 times' },
  { value: 3, label: '3 times' },
  { value: 5, label: '5 times' },
];

/**
 * Returns the play-count choices for an artwork: {@link PLAY_OPTIONS}, plus its own play count
 * at the end when it is not a preset, so it stays selectable.
 */
export function playOptionsFor(plays: number): readonly { value: number; label: string }[] {
  return PLAY_OPTIONS.some((option) => option.value === plays)
    ? PLAY_OPTIONS
    : [...PLAY_OPTIONS, { value: plays, label: `${plays} times` }];
}
