import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { SheetGrid, sheetCellAt } from '../domain/spritesheet';
import SheetGridOverlay from './SheetGridOverlay';

/** Props for {@link SpritesheetPreview}. */
interface Props {
  /** The whole spritesheet. */
  image: ImageData;
  /** The sheet's cell layout, or `null` while it is invalid, which hides the grid and picking. */
  grid: SheetGrid | null;
  /** The first highlighted cell, 1-based in reading order. */
  first: number;
  /** The number of cells to highlight from `first`; `0` highlights none. */
  count: number;
  /** Called when the user clicks a cell, with its 1-based number. */
  onSelectCell: (cell: number) => void;
}

/** Shows a whole spritesheet scaled to fit, and lets the user click its cells. */
export default function SpritesheetPreview({
  image,
  grid,
  first,
  count,
  onSelectCell,
}: Props): React.JSX.Element {
  const { t } = useTranslation();
  const preview = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    preview.current?.getContext('2d')?.putImageData(image, 0, 0);
  }, [image]);

  return (
    <div
      className="sheet-preview"
      style={{ width: `min(100%, calc(100cqh * ${image.width / image.height}))` }}
    >
      <canvas
        ref={preview}
        width={image.width}
        height={image.height}
        role="img"
        aria-label={t('sheet.canvas')}
        className={grid ? 'sheet-preview-selectable' : undefined}
        onClick={(event) => {
          if (!grid) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (!bounds.width || !bounds.height) return;
          const x = ((event.clientX - bounds.left) * image.width) / bounds.width;
          const y = ((event.clientY - bounds.top) * image.height) / bounds.height;
          const cell = sheetCellAt(grid, x, y);
          if (cell !== null) onSelectCell(cell);
        }}
      />
      {grid && (
        <SheetGridOverlay
          width={image.width}
          height={image.height}
          grid={grid}
          first={first}
          count={count}
        />
      )}
    </div>
  );
}
