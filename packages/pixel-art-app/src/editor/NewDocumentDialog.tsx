import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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

/** Returns whether a width or height field holds a valid whole-number dimension. */
function isDimensionValid(value: string): boolean {
  return isValidDimension(Number(value)) && /^\d+$/.test(value);
}

/** Lets the user name a new, fully transparent artwork and choose its fixed width and height. */
export default function NewDocumentDialog({ open, onClose, onCreate }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const [name, setName] = useState(() => t('document.untitled'));
  const [width, setWidth] = useState(String(DEFAULT_DIMENSION));
  const [height, setHeight] = useState(String(DEFAULT_DIMENSION));
  const nameError =
    normalizeName(name).length === 0 || normalizeName(name).length > MAX_NAME_LENGTH
      ? t('newDocument.nameInvalid', { max: MAX_NAME_LENGTH })
      : undefined;
  const dimensionError = (value: string) =>
    isDimensionValid(value)
      ? undefined
      : t('newDocument.dimensionInvalid', { min: MIN_DIMENSION, max: MAX_DIMENSION });
  const widthError = dimensionError(width);
  const heightError = dimensionError(height);
  const invalid = Boolean(nameError || widthError || heightError);

  return (
    <Dialog open={open} onClose={onClose} title={t('newDocument.title')}>
      <form
        className="pixel-stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (invalid) return;
          onCreate(normalizeName(name), Number(width), Number(height));
          onClose();
        }}
      >
        <FieldGroup label={t('common.name')} htmlFor="new-name" error={nameError}>
          <Input id="new-name" value={name} onChange={(event) => setName(event.target.value)} />
        </FieldGroup>
        <div className="pixel-fields">
          <FieldGroup label={t('newDocument.width')} htmlFor="new-width" error={widthError}>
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
          <FieldGroup label={t('newDocument.height')} htmlFor="new-height" error={heightError}>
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
        <p className="pixel-hint">{t('newDocument.hint')}</p>
        <div className="pixel-actions pixel-actions-end">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={invalid}>
            {t('common.create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
