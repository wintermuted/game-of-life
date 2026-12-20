import { forEach, range } from 'lodash';
import { ReactElement } from 'react';
import { LifeGrid } from '@game-of-life/core';
import { translateGrid } from '@game-of-life/util';
import { getCellFillColor } from '../util/cellColor';

/** Returns the left or top edge of a cell, in pixels, with a 1-pixel gap. */
function getCoordinate(rowIndex: number, cellSize: number) {
  return rowIndex + cellSize * rowIndex;
}

/** Props for {@link GridSquares}. */
interface Props {
  /** The live cells to show, keyed by `"x,y"` board coordinates. */
  grid: LifeGrid;
  /** The number of cells on each side of the board. Should be even. */
  gridSize: number;
  /** The width and height of each cell, in pixels. */
  cellSize: number;
  /** Called when the pointer moves onto any cell, with the mouse event. */
  onMouseOver: (e: React.MouseEvent) => void;
}

/** Shows a square board of cells as SVG rectangles, centered on the origin. */
function GridSquares({ onMouseOver, grid, gridSize, cellSize }: Props) {
  const gridRange = range(gridSize);
  const innerDom: ReactElement[] = [];
  const translatedGrid = translateGrid(grid, gridSize);

  forEach(gridRange, (_columnVal, columnIndex) => {
    forEach(gridRange, (_rowVal, rowIndex) => {
      const key = `panel_key_${rowIndex}_${columnIndex}`;
      const x = getCoordinate(rowIndex, cellSize);
      const y = getCoordinate(columnIndex, cellSize);
      const alive = translatedGrid[`${rowIndex},${columnIndex}`];
      const color = getCellFillColor(alive);

      const rect = (
        <rect
          key={key}
          className={key}
          x={x}
          y={y}
          width={cellSize}
          height={cellSize}
          fill={color}
          stroke="#777"
          strokeWidth="1"
          onMouseOver={onMouseOver}
        />
      );

      innerDom.push(rect);
    });
  });

  return (
    <div className="GridSquares">
      <svg>{innerDom}</svg>
    </div>
  );
}

export default GridSquares;
