import { useId } from 'react';
import { FieldGroup, Input } from '@wintermuted/ui-react';

/** Props for {@link SheetNumberField}. */
interface NumberFieldProps {
  /** The field's visible label. */
  label: string;
  /** The text in the field, which may be empty or not yet a valid number while typing. */
  value: string;
  /** The smallest allowed value, inclusive. */
  min: number;
  /** The largest allowed value, inclusive. */
  max: number;
  /** Called when the user changes the text, with the new raw text. */
  onChange: (value: string) => void;
}

/** Lets the user type a whole number for a spritesheet setting, in a labeled field. */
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
