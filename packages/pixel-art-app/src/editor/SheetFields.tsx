import { useId } from 'react';
import { FieldGroup, Input } from '@wintermuted/ui-react';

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
