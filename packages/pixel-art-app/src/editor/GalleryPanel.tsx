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
    <section className="pixel-panel" aria-labelledby="gallery-heading">
      <h2 id="gallery-heading" className="pixel-panel-title">
        Gallery
      </h2>
      <p className="pixel-hint">Open an example as a new copy to edit and save.</p>
      <ul className="pixel-gallery" aria-label="Example artwork">
        {examples.map((example) => (
          <li key={example.id}>
            <button
              type="button"
              className="pixel-gallery-item"
              aria-label={`Open example ${example.name}`}
              title={`${example.name} (${example.width}×${example.height})`}
              onClick={() => onOpen(example)}
            >
              <span className="pixel-gallery-preview">
                <PixelThumbnail image={frameImage(example)} />
              </span>
              <span className="pixel-gallery-name">{example.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
