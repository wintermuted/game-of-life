import { useEffect, useRef } from 'react';
import { PixelImage } from '../domain';

/** Props for {@link PixelThumbnail}. */
interface Props {
  /** The image to preview. */
  image: PixelImage;
  /**
   * The target size of the longer side, in CSS pixels. Each image pixel is scaled by a whole
   * number of at least `1`, so the result may be smaller, or larger for big images. Defaults to
   * `48`.
   */
  size?: number;
}

/**
 * Shows a static preview of one image; transparent pixels show the CSS checkerboard behind it.
 * Hidden from assistive technology.
 */
export default function PixelThumbnail({ image, size = 48 }: Props): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height, pixels } = image;
  const scale = Math.max(1, Math.floor(size / Math.max(width, height)));

  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, width * scale, height * scale);
    pixels.forEach((color, index) => {
      if (!color) return;
      context.fillStyle = color;
      context.fillRect((index % width) * scale, Math.floor(index / width) * scale, scale, scale);
    });
  }, [width, height, pixels, scale]);

  return (
    <canvas
      ref={ref}
      className="pixel-thumbnail"
      width={width * scale}
      height={height * scale}
      aria-hidden="true"
    />
  );
}
