import { useId } from 'react';
import { SheetGrid, sheetCell } from '../domain/spritesheet';

/** Props for {@link SheetGridOverlay}. */
interface Props {
  /** The sheet's width, in pixels. */
  width: number;
  /** The sheet's height, in pixels. */
  height: number;
  /** The sheet's cell layout. */
  grid: SheetGrid;
  /** The first highlighted cell, 1-based in reading order. */
  first: number;
  /** The number of cells to highlight from `first`; `0` highlights none. */
  count: number;
  /** Whether to outline every cell. Defaults to `true`. */
  showGrid?: boolean;
}

/**
 * Shows a spritesheet's cell outlines and highlights a range of cells, scaled to sit over the
 * canvas. Hidden from assistive technology.
 */
export default function SheetGridOverlay({
  width,
  height,
  grid,
  first,
  count,
  showGrid = true,
}: Props): React.JSX.Element {
  const pattern = useId();
  return (
    <svg className="sheet-overlay" aria-hidden="true" viewBox={`0 0 ${width} ${height}`}>
      {showGrid && (
        <>
          <defs>
            <pattern
              id={pattern}
              patternUnits="userSpaceOnUse"
              x={grid.marginX}
              y={grid.marginY}
              width={grid.width + grid.gapX}
              height={grid.height + grid.gapY}
            >
              <rect width={grid.width} height={grid.height} className="sheet-grid-cell" />
            </pattern>
          </defs>
          <rect
            x={grid.marginX}
            y={grid.marginY}
            width={grid.columns * (grid.width + grid.gapX) - grid.gapX}
            height={grid.rows * (grid.height + grid.gapY) - grid.gapY}
            fill={`url(#${pattern})`}
          />
        </>
      )}
      {Array.from({ length: count }, (_, index) => {
        const cell = first + index;
        const { x, y } = sheetCell(grid, cell);
        return (
          <rect
            key={cell}
            x={x}
            y={y}
            width={grid.width}
            height={grid.height}
            className="sheet-selected-cell"
          />
        );
      })}
    </svg>
  );
}
