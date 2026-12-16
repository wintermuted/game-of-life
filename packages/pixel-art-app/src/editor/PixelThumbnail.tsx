import { useEffect, useRef } from 'react';
import { PixelDocument } from '../domain';

interface Props {
  document: PixelDocument;
  size?: number;
}

// Static preview of a document; transparent pixels show the CSS checkerboard behind it.
export default function PixelThumbnail({ document, size = 48 }: Props): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const scale = Math.max(1, Math.floor(size / Math.max(document.width, document.height)));

  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, document.width * scale, document.height * scale);
    document.pixels.forEach((color, index) => {
      if (!color) return;
      context.fillStyle = color;
      context.fillRect(
        (index % document.width) * scale,
        Math.floor(index / document.width) * scale,
        scale,
        scale,
      );
    });
  }, [document, scale]);

  return (
    <canvas
      ref={ref}
      className="pixel-thumbnail"
      width={document.width * scale}
      height={document.height * scale}
      aria-hidden="true"
    />
  );
}
