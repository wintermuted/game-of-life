import { useTranslation } from 'react-i18next';
import { Button } from '@wintermuted/ui-react';
import { EXAMPLE_DOCUMENTS, PixelDocument, frameImage } from '../domain';
import PixelThumbnail from './PixelThumbnail';

/** Props for {@link GalleryPanel}. */
interface Props {
  /** Called with the example the user picks. The caller opens it as a new, unsaved copy. */
  onOpen: (example: PixelDocument) => void;
  /** The examples to show. Defaults to the built-in `EXAMPLE_DOCUMENTS`. */
  examples?: readonly PixelDocument[];
}

/** Shows the example artworks as thumbnails and lets the user open one to edit. */
export default function GalleryPanel({
  onOpen,
  examples = EXAMPLE_DOCUMENTS,
}: Props): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <section className="pixel-stack" aria-label={t('gallery.label')}>
      <p className="pixel-hint">{t('gallery.hint')}</p>
      <ul className="pixel-gallery" aria-label={t('gallery.list')}>
        {examples.map((example) => (
          <li key={example.id}>
            <Button
              variant="secondary"
              className="pixel-gallery-item"
              aria-label={t('gallery.open', { name: example.name })}
              onClick={() => onOpen(example)}
            >
              <span className="pixel-gallery-preview">
                <PixelThumbnail image={frameImage(example)} />
              </span>
            </Button>
            <span className="pixel-hint" aria-hidden="true" translate="no">
              {example.name}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
