import { useEffect, useRef } from 'react';
import { SheetGrid, sheetCellAt } from '../domain/spritesheet';
import SheetGridOverlay from './SheetGridOverlay';

interface Props {
  image: ImageData;
  grid: SheetGrid | null;
  first: number;
  count: number;
  onSelectCell: (cell: number) => void;
}

export default function SpritesheetPreview({
  image,
  grid,
  first,
  count,
  onSelectCell,
}: Props): React.JSX.Element {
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
        aria-label="Full spritesheet"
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
