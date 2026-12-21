/** The space between an icon and the popover beside it, in pixels. */
const POPOVER_GAP = 8;

/** Where a popover that a script positions starts, in viewport pixels. */
export interface PopoverAnchor {
  /** The popover's left edge in left-to-right text, and its right edge in right-to-left text. */
  left: number;
  /** The vertical centre of the popover. */
  top: number;
}

/**
 * Returns where to place a popover beside an element: past its inline-end edge and
 * vertically centred on it.
 *
 * Pair it with `.rules-popover-floating`, whose transform shifts the popover back by its
 * own width when the element's text direction is right to left.
 *
 * @param element - The element the popover points at.
 * @returns The anchor, in viewport pixels.
 */
export function getPopoverAnchor(element: Element): PopoverAnchor {
  const bounds = element.getBoundingClientRect();
  const isRightToLeft = getComputedStyle(element).direction === 'rtl';
  return {
    left: isRightToLeft ? bounds.left - POPOVER_GAP : bounds.right + POPOVER_GAP,
    top: bounds.top + bounds.height / 2,
  };
}
