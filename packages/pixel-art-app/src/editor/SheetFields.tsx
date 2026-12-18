import { useId, useState } from 'react';
import { FieldGroup, Input } from '@wintermuted/ui-react';

export function wholeNumber(value: string): number {
  return /^\d+$/.test(value) ? Number(value) : NaN;
}

interface NumberFieldProps {
  label: string;
  value: string;
  min: number;
  max: number;
  onChange: (value: string) => void;
}

export function SheetNumberField({
  label,
  value,
  min,
  max,
  onChange,
}: NumberFieldProps): React.JSX.Element {
  const id = useId();
  return (
    <FieldGroup label={label} htmlFor={id}>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        step={1}
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </FieldGroup>
  );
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
