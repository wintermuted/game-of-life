import { useState } from 'react';

export function wholeNumber(value: string): number {
  return /^\d+$/.test(value) ? Number(value) : NaN;
}

interface SheetRange {
  first: string;
  last: string;
  anchor: number | null;
  reset: (first?: number, last?: number) => void;
  setFirst: (value: string) => void;
  setLast: (value: string) => void;
  pick: (cell: number) => void;
}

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
