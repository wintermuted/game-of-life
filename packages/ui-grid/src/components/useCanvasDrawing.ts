import { RefObject, useEffect } from 'react';
import { LifeGrid } from '@game-of-life/core';
import { ColorPalette } from '@game-of-life/ui';
import { translateGridToViewport } from '@game-of-life/util';
import { getCellFillColor } from '../util/cellColor';
import { CELL_GAP, fillCell, getCellOrigin } from '../canvas';

/** The cell under the pointer, in both canvas and board coordinates. */
export interface HoveredCell {
  /** The 0-based canvas column, counted from the left. */
  canvasColumnIndex: number;
  /** The 0-based canvas row, counted from the top. */
  canvasRowIndex: number;
  /** The board coordinate key, as `"x,y"`. */
  coordinate: string;
}

/** A cell's place on the canvas. May be outside the visible area. */
interface CanvasPosition {
  /** The 0-based canvas column, counted from the left. */
  canvasColumnIndex: number;
  /** The 0-based canvas row, counted from the top. */
  canvasRowIndex: number;
}

/** Inputs for {@link useCanvasDrawing}. */
interface Options {
  /** The canvas to draw on. Nothing is drawn while it is `null`. */
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** The live cells to draw, keyed by `"x,y"` board coordinates. */
  grid: LifeGrid;
  /** The number of cell columns that fit on the canvas. */
  calculatedGridColumns: number;
  /** The number of cell rows that fit on the canvas. */
  calculatedGridRows: number;
  /** The width and height of each cell, in pixels. */
  cellSize: number;
  /** The canvas width, in pixels. Nothing is drawn while it is `0`. */
  canvasWidth: number;
  /** The canvas height, in pixels. Nothing is drawn while it is `0`. */
  canvasHeight: number;
  /** The horizontal pan, in cells. Positive values move the view right. */
  offsetX: number;
  /** The vertical pan, in cells. Positive values move the view down. */
  offsetY: number;
  /**
   * The palette that colors dead cells and the four center cells. When omitted, dead cells get
   * the built-in colors.
   */
  palette?: ColorPalette;
  /** Whether to use the dark theme's colors. */
  isDark: boolean;
  /** The cell under the pointer, or `null` when there is none. */
  hoveredCell: HoveredCell | null;
  /** The keyboard cursor's cell, outlined while the board has keyboard focus, or `null`. */
  cursorCell: HoveredCell | null;
  /** Whether edit mode is on. The hover and stamp previews need it. */
  isEditMode: boolean;
  /** The pointer tool. The stamp preview is only drawn for `stamp`. */
  activeEditTool: 'pencil' | 'eraser' | 'selection' | 'grab' | 'stamp';
  /** The pattern previewed under the pointer by the stamp tool, or `null`. */
  stampPattern: LifeGrid | null;
  /** The color of the stamp preview. */
  activeDrawColor: string;
  /** The next generation, to highlight births and deaths. `null` for none. */
  birthDeathPreviewGrid: LifeGrid | null;
  /** The cells to highlight as selected, or `null` for none. */
  selectionGrid: LifeGrid | null;
  /** The `"x,y"` cell where the selection drag started, or `null`. */
  selectionStartCoordinate: string | null;
  /** The `"x,y"` cell where the selection drag is now, or `null`. */
  selectionEndCoordinate: string | null;
  /** Returns the canvas cell for an `"x,y"` key, or `null` if invalid. */
  getCanvasPositionFromCoordinate: (coordinate: string) => CanvasPosition | null;
  /** Returns the on-canvas cells the stamp would fill at a hovered cell. */
  getStampPreviewCanvasCells: (
    cell: HoveredCell,
  ) => Array<{ rowIndex: number; columnIndex: number }>;
}

/** Returns the left or top edge of a canvas cell, in pixels. */
function getCoordinate(rowIndex: number, cellSize: number): number {
  return getCellOrigin(rowIndex, { cellSize, gap: CELL_GAP });
}

/**
 * Draws diagonal cross-hatching inside a square, clipped to its edges.
 *
 * @param ctx - The canvas context. Its state is restored afterward.
 * @param x - The square's left edge, in pixels.
 * @param y - The square's top edge, in pixels.
 * @param size - The square's width and height, in pixels. Nothing is drawn
 * at `1` or less.
 * @param strokeColor - The CSS color of the lines.
 * @param spacing - The distance between lines, in pixels. Defaults to `4`.
 */
function drawCrossHatchCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  strokeColor: string,
  spacing = 4,
): void {
  if (size <= 1) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;

  for (let offset = -size; offset <= size * 2; offset += spacing) {
    ctx.beginPath();
    ctx.moveTo(x + offset, y);
    ctx.lineTo(x + offset + size, y + size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + offset, y + size);
    ctx.lineTo(x + offset + size, y);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Redraws the board canvas whenever any input changes.
 *
 * Draws the cells, selection, next-generation preview, hover and stamp
 * previews, the selection rectangle, the x and y axes and the keyboard
 * cursor, in that order.
 */
export default function useCanvasDrawing({
  canvasRef,
  grid,
  calculatedGridColumns,
  calculatedGridRows,
  cellSize,
  canvasWidth,
  canvasHeight,
  offsetX,
  offsetY,
  palette,
  isDark,
  hoveredCell,
  cursorCell,
  isEditMode,
  activeEditTool,
  stampPattern,
  activeDrawColor,
  birthDeathPreviewGrid,
  selectionGrid,
  selectionStartCoordinate,
  selectionEndCoordinate,
  getCanvasPositionFromCoordinate,
  getStampPreviewCanvasCells,
}: Options): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvasWidth || !canvasHeight) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear the canvas
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    const translatedGrid = translateGridToViewport(
      grid,
      calculatedGridColumns,
      calculatedGridRows,
      offsetX,
      offsetY,
    );
    const translatedBirthDeathPreviewGrid = birthDeathPreviewGrid
      ? translateGridToViewport(
          birthDeathPreviewGrid,
          calculatedGridColumns,
          calculatedGridRows,
          offsetX,
          offsetY,
        )
      : null;
    const translatedSelectionGrid = selectionGrid
      ? translateGridToViewport(
          selectionGrid,
          calculatedGridColumns,
          calculatedGridRows,
          offsetX,
          offsetY,
        )
      : null;

    const halfCols = Math.floor(calculatedGridColumns / 2);
    const halfRows = Math.floor(calculatedGridRows / 2);
    const axisXCanvasIndex = halfCols - offsetX;
    const axisYCanvasIndex = halfRows - 1 - offsetY;
    const axisStrokeColor = isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(9, 105, 218, 0.35)';
    const hoverFillColor = isDark ? 'rgba(255, 196, 61, 0.24)' : 'rgba(176, 92, 0, 0.18)';
    const hoverStrokeColor = isDark ? 'rgba(255, 220, 110, 0.98)' : 'rgba(111, 58, 0, 0.96)';
    const selectionFillColor = isDark ? 'rgba(96, 165, 250, 0.22)' : 'rgba(37, 99, 235, 0.16)';
    const selectionStrokeColor = isDark ? 'rgba(147, 197, 253, 0.96)' : 'rgba(29, 78, 216, 0.88)';
    const selectionRectStrokeColor = isDark
      ? 'rgba(147, 197, 253, 0.95)'
      : 'rgba(29, 78, 216, 0.95)';
    const selectionRectFillColor = isDark ? 'rgba(96, 165, 250, 0.08)' : 'rgba(37, 99, 235, 0.08)';
    const stampPreviewHatchColor = isDark ? 'rgba(248, 250, 252, 0.42)' : 'rgba(15, 23, 42, 0.28)';
    const previewBirthFillColor = isDark ? 'rgba(34, 197, 94, 0.38)' : 'rgba(34, 197, 94, 0.32)';
    const previewDeathStrokeColor = isDark
      ? 'rgba(248, 113, 113, 0.98)'
      : 'rgba(220, 38, 38, 0.94)';

    // Draw all visible cells using the currently available canvas space. The center cells are the
    // four that meet where the axes cross, from (-1,-1) to (0,0) on the board.
    for (let columnIndex = 0; columnIndex < calculatedGridRows; columnIndex++) {
      for (let rowIndex = 0; rowIndex < calculatedGridColumns; rowIndex++) {
        const x = getCoordinate(rowIndex, cellSize);
        const y = getCoordinate(columnIndex, cellSize);
        const cellColor = translatedGrid[`${rowIndex},${columnIndex}`];
        const isCenter =
          (rowIndex === axisXCanvasIndex - 1 || rowIndex === axisXCanvasIndex) &&
          (columnIndex === axisYCanvasIndex || columnIndex === axisYCanvasIndex + 1);
        const color = getCellFillColor(cellColor, palette, isDark, isCenter);

        fillCell(ctx, rowIndex, columnIndex, color, { cellSize, gap: CELL_GAP });

        if (translatedSelectionGrid?.[`${rowIndex},${columnIndex}`]) {
          ctx.fillStyle = selectionFillColor;
          ctx.fillRect(x, y, cellSize, cellSize);
          ctx.strokeStyle = selectionStrokeColor;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, cellSize - 1), Math.max(0, cellSize - 1));
        }
      }
    }

    if (translatedBirthDeathPreviewGrid) {
      const currentCellCoordinates = new Set(Object.keys(translatedGrid));
      for (const coordinate of Object.keys(translatedBirthDeathPreviewGrid)) {
        if (!currentCellCoordinates.has(coordinate)) {
          const [rowString, columnString] = coordinate.split(',');
          const rowIndex = Number(rowString);
          const columnIndex = Number(columnString);
          if (!Number.isFinite(rowIndex) || !Number.isFinite(columnIndex)) continue;

          const x = getCoordinate(rowIndex, cellSize);
          const y = getCoordinate(columnIndex, cellSize);
          ctx.save();
          ctx.fillStyle = previewBirthFillColor;
          ctx.fillRect(x, y, cellSize, cellSize);
          ctx.restore();
        }
      }

      const nextCellCoordinates = new Set(Object.keys(translatedBirthDeathPreviewGrid));
      for (const coordinate of Object.keys(translatedGrid)) {
        if (!nextCellCoordinates.has(coordinate)) {
          const [rowString, columnString] = coordinate.split(',');
          const rowIndex = Number(rowString);
          const columnIndex = Number(columnString);
          if (!Number.isFinite(rowIndex) || !Number.isFinite(columnIndex)) continue;

          const x = getCoordinate(rowIndex, cellSize);
          const y = getCoordinate(columnIndex, cellSize);
          ctx.save();
          ctx.strokeStyle = previewDeathStrokeColor;
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, cellSize - 1), Math.max(0, cellSize - 1));
          ctx.restore();
        }
      }
    }

    if (isEditMode && hoveredCell) {
      const hoverX = getCoordinate(hoveredCell.canvasColumnIndex, cellSize);
      const hoverY = getCoordinate(hoveredCell.canvasRowIndex, cellSize);
      ctx.fillStyle = hoverFillColor;
      ctx.fillRect(hoverX, hoverY, cellSize, cellSize);
      ctx.strokeStyle = hoverStrokeColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        hoverX + 0.5,
        hoverY + 0.5,
        Math.max(0, cellSize - 1),
        Math.max(0, cellSize - 1),
      );
    }

    if (selectionStartCoordinate && selectionEndCoordinate) {
      const startPosition = getCanvasPositionFromCoordinate(selectionStartCoordinate);
      const endPosition = getCanvasPositionFromCoordinate(selectionEndCoordinate);

      if (startPosition && endPosition) {
        const minColumnIndex = Math.min(
          startPosition.canvasColumnIndex,
          endPosition.canvasColumnIndex,
        );
        const maxColumnIndex = Math.max(
          startPosition.canvasColumnIndex,
          endPosition.canvasColumnIndex,
        );
        const minRowIndex = Math.min(startPosition.canvasRowIndex, endPosition.canvasRowIndex);
        const maxRowIndex = Math.max(startPosition.canvasRowIndex, endPosition.canvasRowIndex);
        const rectX = getCoordinate(minColumnIndex, cellSize);
        const rectY = getCoordinate(minRowIndex, cellSize);
        const rectWidth = getCoordinate(maxColumnIndex, cellSize) + cellSize - rectX;
        const rectHeight = getCoordinate(maxRowIndex, cellSize) + cellSize - rectY;

        ctx.fillStyle = selectionRectFillColor;
        ctx.fillRect(rectX, rectY, rectWidth, rectHeight);
        ctx.strokeStyle = selectionRectStrokeColor;
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          rectX + 0.5,
          rectY + 0.5,
          Math.max(0, rectWidth - 1),
          Math.max(0, rectHeight - 1),
        );
        ctx.setLineDash([]);
      }
    }

    if (isEditMode && activeEditTool === 'stamp' && stampPattern && hoveredCell) {
      const stampPreviewCells = getStampPreviewCanvasCells(hoveredCell);

      if (stampPreviewCells.length > 0) {
        for (const previewCell of stampPreviewCells) {
          const previewX = getCoordinate(previewCell.rowIndex, cellSize);
          const previewY = getCoordinate(previewCell.columnIndex, cellSize);

          ctx.save();
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = activeDrawColor;
          ctx.fillRect(previewX, previewY, cellSize, cellSize);
          ctx.restore();

          drawCrossHatchCell(
            ctx,
            previewX,
            previewY,
            cellSize,
            stampPreviewHatchColor,
            Math.max(3, Math.floor(cellSize / 3)),
          );
        }
      }
    }

    // Draw the y-axis as the left border of the x=0 column.
    if (axisXCanvasIndex >= 0 && axisXCanvasIndex < calculatedGridColumns) {
      const axisLeftX = getCoordinate(axisXCanvasIndex, cellSize);
      ctx.strokeStyle = axisStrokeColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(axisLeftX, 0);
      ctx.lineTo(axisLeftX, canvasHeight);
      ctx.stroke();
    }

    // Draw the x-axis as the bottom border of the y=0 row.
    if (axisYCanvasIndex >= 0 && axisYCanvasIndex < calculatedGridRows) {
      const axisBottomY = getCoordinate(axisYCanvasIndex, cellSize) + cellSize;
      ctx.strokeStyle = axisStrokeColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, axisBottomY);
      ctx.lineTo(canvasWidth, axisBottomY);
      ctx.stroke();
    }

    // Outline the keyboard cursor twice, so one ring contrasts with any cell color.
    if (cursorCell) {
      const cursorX = getCoordinate(cursorCell.canvasColumnIndex, cellSize);
      const cursorY = getCoordinate(cursorCell.canvasRowIndex, cellSize);
      ctx.lineWidth = 2;
      ctx.strokeStyle = isDark ? '#000000' : '#ffffff';
      ctx.strokeRect(cursorX - 3, cursorY - 3, cellSize + 6, cellSize + 6);
      ctx.strokeStyle = isDark ? '#ffd33d' : '#0550ae';
      ctx.strokeRect(cursorX - 1, cursorY - 1, cellSize + 2, cellSize + 2);
    }
  }, [
    canvasRef,
    grid,
    calculatedGridColumns,
    calculatedGridRows,
    cellSize,
    canvasWidth,
    canvasHeight,
    offsetX,
    offsetY,
    palette,
    isDark,
    hoveredCell,
    cursorCell,
    isEditMode,
    activeEditTool,
    stampPattern,
    activeDrawColor,
    birthDeathPreviewGrid,
    selectionGrid,
    selectionStartCoordinate,
    selectionEndCoordinate,
    getCanvasPositionFromCoordinate,
    getStampPreviewCanvasCells,
  ]);
}
