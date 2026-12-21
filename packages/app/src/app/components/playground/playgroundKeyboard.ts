const GENERATION_SPEED_MIN = 1;
const GENERATION_SPEED_MAX = 10;
/**
 * Returns whether a keyboard event target should keep its own key handling: a form control,
 * button or editable element, or anything inside an open modal dialog.
 */
export function isInteractiveKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;

  const tagName = target.tagName.toLowerCase();
  return (
    target.isContentEditable ||
    ['input', 'textarea', 'select', 'button', 'summary'].includes(tagName) ||
    target.closest('[aria-modal="true"]') !== null
  );
}

/** Limits a generation speed to the supported range of `1` to `10`. */
export function clampGenerationSpeed(value: number): number {
  return Math.min(GENERATION_SPEED_MAX, Math.max(GENERATION_SPEED_MIN, value));
}
