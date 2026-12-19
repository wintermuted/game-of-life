import { useState } from 'react';

/** Returns a string of digits as a number, or `NaN` for anything else, including `''`. */
export function wholeNumber(value: string): number {
  return /^\d+$/.test(value) ? Number(value) : NaN;
}

/** A range of spritesheet cells being edited, as field text and by picking cells. */
interface SheetRange {
  /** The text of the first cell's field, a 1-based cell number when valid. */
  first: string;
  /** The text of the last cell's field, a 1-based cell number when valid. */
  last: string;
  /** The cell picked as one end of a new range, or `null` when no pick is in progress. */
  anchor: number | null;
  /** Sets both ends and cancels any pick. Each end defaults to `1`. */
  reset: (first?: number, last?: number) => void;
  /** Sets the first cell's text and cancels any pick. */
  setFirst: (value: string) => void;
  /** Sets the last cell's text and cancels any pick. */
  setLast: (value: string) => void;
  /**
   * Picks a cell: the first pick selects just that cell and becomes the anchor; the second
   * selects the range between the anchor and the cell, in either order.
   */
  pick: (cell: number) => void;
}

/**
 * Returns the state of a spritesheet cell range that the user can type or pick.
 *
 * @param initialFirst - The first cell, 1-based. Defaults to `1`.
 * @param initialLast - The last cell, 1-based. Defaults to `1`.
 */
export function useSheetRange(initialFirst = 1, initialLast = 1): SheetRange {
  const [first, setFirst] = useState(String(initialFirst));
  const [last, setLast] = useState(String(initialLast));
  const [anchor, setAnchor] = useState<number | null>(null);

  return {
    first,
    last,
    anchor,
    reset: (start = 1, end = 1) => {
      setAnchor(null);
      setFirst(String(start));
      setLast(String(end));
    },
    setFirst: (value) => {
      setAnchor(null);
      setFirst(value);
    },
    setLast: (value) => {
      setAnchor(null);
      setLast(value);
    },
    pick: (cell) => {
      setAnchor(anchor === null ? cell : null);
      setFirst(String(anchor === null ? cell : Math.min(anchor, cell)));
      setLast(String(anchor === null ? cell : Math.max(anchor, cell)));
    },
  };
}
