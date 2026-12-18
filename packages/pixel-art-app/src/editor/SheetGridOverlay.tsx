import { useId } from 'react';
import { SheetGrid, sheetCell } from '../domain/spritesheet';

interface Props {
  width: number;
  height: number;
  grid: SheetGrid;
  first: number;
  count: number;
  showGrid?: boolean;
}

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
