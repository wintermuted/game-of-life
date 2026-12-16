import { useState } from 'react';
import { Button, Dialog, FieldGroup, Input } from '@wintermuted/ui-react';
import {
  DEFAULT_DIMENSION,
  MAX_DIMENSION,
  MAX_NAME_LENGTH,
  MIN_DIMENSION,
  isValidDimension,
  normalizeName,
} from '../domain';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, width: number, height: number) => void;
}

function dimensionError(value: string): string | undefined {
  return isValidDimension(Number(value)) && /^\d+$/.test(value)
    ? undefined
    : `Enter a whole number from ${MIN_DIMENSION} to ${MAX_DIMENSION}.`;
}

export default function NewDocumentDialog({ open, onClose, onCreate }: Props): React.JSX.Element {
  const [name, setName] = useState('Untitled');
  const [width, setWidth] = useState(String(DEFAULT_DIMENSION));
  const [height, setHeight] = useState(String(DEFAULT_DIMENSION));
  const nameError =
    normalizeName(name).length === 0 || normalizeName(name).length > MAX_NAME_LENGTH
      ? `Enter a name of 1-${MAX_NAME_LENGTH} characters.`
      : undefined;
  const widthError = dimensionError(width);
  const heightError = dimensionError(height);
  const invalid = Boolean(nameError || widthError || heightError);

  return (
    <Dialog open={open} onClose={onClose} title="New pixel art">
      <form
        className="pixel-new-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (invalid) return;
          onCreate(normalizeName(name), Number(width), Number(height));
          onClose();
        }}
      >
        <FieldGroup label="Name" htmlFor="new-name" error={nameError}>
          <Input id="new-name" value={name} onChange={(event) => setName(event.target.value)} />
        </FieldGroup>
        <div className="pixel-new-dimensions">
          <FieldGroup label="Width (pixels)" htmlFor="new-width" error={widthError}>
            <Input
              id="new-width"
              type="number"
              inputMode="numeric"
              min={MIN_DIMENSION}
              max={MAX_DIMENSION}
              step={1}
              value={width}
              onChange={(event) => setWidth(event.target.value)}
            />
          </FieldGroup>
          <FieldGroup label="Height (pixels)" htmlFor="new-height" error={heightError}>
            <Input
              id="new-height"
              type="number"
              inputMode="numeric"
              min={MIN_DIMENSION}
              max={MAX_DIMENSION}
              step={1}
              value={height}
              onChange={(event) => setHeight(event.target.value)}
            />
          </FieldGroup>
        </div>
        <p className="pixel-hint">
          Dimensions are fixed after creation. New artwork starts fully transparent.
        </p>
        <div className="pixel-dialog-actions">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={invalid}>
            Create
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
