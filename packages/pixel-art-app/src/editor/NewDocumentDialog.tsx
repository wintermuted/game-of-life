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

/** Props for {@link NewDocumentDialog}. */
interface Props {
  /** Whether the dialog is shown. */
  open: boolean;
  /** Called when the dialog closes, after the user cancels or creates an artwork. */
  onClose: () => void;
  /**
   * Called when the user creates an artwork, with its normalized name and its width and height in
   * pixels. The dialog closes itself afterwards.
   */
  onCreate: (name: string, width: number, height: number) => void;
}

/** Returns an error message for a width or height field, or `undefined` if it is valid. */
function dimensionError(value: string): string | undefined {
  return isValidDimension(Number(value)) && /^\d+$/.test(value)
    ? undefined
    : `Enter a whole number from ${MIN_DIMENSION} to ${MAX_DIMENSION}.`;
}

/** Lets the user name a new, fully transparent artwork and choose its fixed width and height. */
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
        className="pixel-stack"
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
        <div className="pixel-fields">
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
        <div className="pixel-actions pixel-actions-end">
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
