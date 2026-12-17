import { Button } from '@wintermuted/ui-react';
import { EXAMPLE_DOCUMENTS, PixelDocument, frameImage } from '../domain';
import PixelThumbnail from './PixelThumbnail';

interface Props {
  onOpen: (example: PixelDocument) => void;
  examples?: readonly PixelDocument[];
}

export default function GalleryPanel({
  onOpen,
  examples = EXAMPLE_DOCUMENTS,
}: Props): React.JSX.Element {
  return (
    <section className="pixel-stack" aria-label="Examples">
      <p className="pixel-hint">Open an example as a new copy to edit and save.</p>
      <ul className="pixel-gallery" aria-label="Example artwork">
        {examples.map((example) => (
          <li key={example.id}>
            <Button
              variant="secondary"
              className="pixel-gallery-item"
              aria-label={`Open example ${example.name}`}
              onClick={() => onOpen(example)}
            >
              <span className="pixel-gallery-preview">
                <PixelThumbnail image={frameImage(example)} />
              </span>
            </Button>
            <span className="pixel-hint" aria-hidden="true">
              {example.name}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
