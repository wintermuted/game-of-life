import {
  useCallback,
  type FocusEvent,
  type KeyboardEvent,
  type RefCallback,
  type RefObject,
} from 'react';

/** The props {@link useDetailsMenu} returns for a `<details>` menu. */
export interface DetailsMenuProps {
  /** The ref to attach to the `<details>` element. */
  ref: RefCallback<HTMLDetailsElement>;
  /** Closes the menu when focus moves to an element outside it. */
  onBlur: (event: FocusEvent<HTMLDetailsElement>) => void;
  /** Closes the menu on Escape and moves focus back to its summary. */
  onKeyDown: (event: KeyboardEvent<HTMLDetailsElement>) => void;
}

/** Closes a `<details>` menu when focus moves to an element outside it. */
function closeWhenFocusLeaves(event: FocusEvent<HTMLDetailsElement>): void {
  const details = event.currentTarget;
  const next = event.relatedTarget;
  if (details.open && next instanceof Node && !details.contains(next)) {
    details.removeAttribute('open');
  }
}

/**
 * Closes a `<details>` menu on Escape and moves focus back to its summary. Stops the key there, so
 * nested menus close one at a time.
 */
function closeOnEscape(event: KeyboardEvent<HTMLDetailsElement>): void {
  const details = event.currentTarget;
  if (event.key !== 'Escape' || event.defaultPrevented || !details.open) return;
  event.preventDefault();
  event.stopPropagation();
  details.removeAttribute('open');
  details.querySelector<HTMLElement>(':scope > summary')?.focus();
}

/**
 * Returns props that make a `<details>` element behave as a menu that gets out of the way. The menu
 * closes when focus moves to an element outside it, when a pointer is pressed outside it, and on
 * Escape, which also moves focus back to its summary.
 *
 * @param elementRef - A ref to keep pointing at the `<details>` element, for callers that also
 *   need the element. Defaults to none.
 */
export function useDetailsMenu(
  elementRef?: RefObject<HTMLDetailsElement | null>,
): DetailsMenuProps {
  const ref = useCallback(
    (details: HTMLDetailsElement | null) => {
      if (elementRef) elementRef.current = details;
      if (!details) return undefined;
      const closeOnOutsidePointer = (event: PointerEvent): void => {
        if (details.open && event.target instanceof Node && !details.contains(event.target)) {
          details.removeAttribute('open');
        }
      };
      // Capture, so presses that other handlers stop from bubbling still close the menu.
      document.addEventListener('pointerdown', closeOnOutsidePointer, true);
      return () => {
        document.removeEventListener('pointerdown', closeOnOutsidePointer, true);
        if (elementRef) elementRef.current = null;
      };
    },
    [elementRef],
  );
  return { ref, onBlur: closeWhenFocusLeaves, onKeyDown: closeOnEscape };
}
