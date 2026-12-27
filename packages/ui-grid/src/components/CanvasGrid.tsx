import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_LIVE_CELL_COLOR, LifeGrid } from '@game-of-life/core';
import useCanvasDrawing, { HoveredCell } from './useCanvasDrawing';
import { ColorPalette, useThemeMode } from '@game-of-life/ui';
import { CELL_GAP, hitTestCell } from '../canvas';
import {
  fromCanvasIndices,
  getGridBounds,
  parseCoordinateKey,
  toCanvasCell,
} from './boardGeometry';
import useBoardCursor from './useBoardCursor';
import BoardDescription from './BoardDescription';
import { getDescriptionIds } from './boardDescriptionIds';

/** Props for {@link CanvasGrid}. */
interface Props {
  /** The live cells to draw, keyed by `"x,y"` board coordinates. */
  grid: LifeGrid;
  /** The next generation, to highlight births and deaths. `null` for none. */
  birthDeathPreviewGrid?: LifeGrid | null;
  /** Not used; the visible size comes from `cellSize` and the element. */
  gridSize: number;
  /** The width and height of each cell, in pixels. */
  cellSize: number;
  /** Called when the hovered `"x,y"` cell changes, or `null` on leave. */
  onHoverCoordinateChange?: (coordinate: string | null) => void;
  /** Called when the user right-clicks a cell, with its `"x,y"` key. */
  onContextCoordinateRequest?: (coordinate: string) => void;
  /** Called before a paint stroke or stamp changes the board. */
  onPaintStart?: () => void;
  /** The cells to highlight as selected. Defaults to `null`, for none. */
  selectionGrid?: LifeGrid | null;
  /** The cell where the selection drag started. Defaults to `null`. */
  selectionStartCoordinate?: string | null;
  /** The cell where the selection drag is now. Defaults to `null`. */
  selectionEndCoordinate?: string | null;
  /** Called when the user presses on a cell with the selection tool. */
  onSelectionStart?: (coordinate: string) => void;
  /** Called when the user drags the selection onto a new cell. */
  onSelectionChange?: (coordinate: string) => void;
  /** Called when the user releases or leaves the board while selecting. */
  onSelectionEnd?: () => void;
  /** The horizontal pan, in cells; positive moves right. Defaults to `0`. */
  offsetX?: number;
  /** The vertical pan, in cells; positive moves down. Defaults to `0`. */
  offsetY?: number;
  /**
   * The palette that colors dead cells and the four center cells. When omitted, dead cells get
   * the built-in colors.
   */
  palette?: ColorPalette;
  /** Whether the user can paint, select and stamp. Defaults to `false`. */
  isEditMode?: boolean;
  /** Called per cell a stroke crosses, with the new color, `null` to erase. */
  onCellPaint?: (coordinate: string, nextCellColor: string | null) => void;
  /** The pencil and stamp color. Defaults to `DEFAULT_LIVE_CELL_COLOR`. */
  activeDrawColor?: string;
  /** The pointer tool; `grab` works outside edit mode. Defaults to `pencil`. */
  activeEditTool?: 'pencil' | 'eraser' | 'selection' | 'grab' | 'stamp';
  /** The pattern the stamp tool places on the hovered cell, or `null`. */
  stampPattern?: LifeGrid | null;
  /** Called when the user clicks a cell with the stamp tool. */
  onStampPatternAtCoordinate?: (coordinate: string) => void;
  /**
   * Called to pan the view by whole cells: when the user drags with the grab
   * tool, or when the keyboard cursor moves off the canvas.
   */
  onPanByDrag?: (deltaX: number, deltaY: number) => void;
  /** The number of generations played, for screen readers. Defaults to `0`. */
  generation?: number;
  /**
   * Whether the board is only decoration: not focusable, with no keyboard
   * cursor or screen reader text. Defaults to `false`.
   */
  isDecorative?: boolean;
  /** Called when the number of visible columns or rows, or the pan, changes. */
  onViewportMetricsChange?: (metrics: {
    columns: number;
    rows: number;
    offsetX: number;
    offsetY: number;
  }) => void;
}

/**
 * Draws the board on a canvas that fills its container, and lets the user
 * paint, erase, select, stamp and pan with the pointer, or with a keyboard
 * cursor while the board has focus.
 *
 * Board `y` increases upward. The origin sits at the canvas center, shifted
 * by `offsetX` and `offsetY`.
 */
function CanvasGrid({
  onHoverCoordinateChange,
  onContextCoordinateRequest,
  onPaintStart,
  selectionGrid = null,
  selectionStartCoordinate = null,
  selectionEndCoordinate = null,
  onSelectionStart,
  onSelectionChange,
  onSelectionEnd,
  grid,
  birthDeathPreviewGrid = null,
  cellSize,
  offsetX = 0,
  offsetY = 0,
  palette,
  isEditMode = false,
  onCellPaint,
  activeDrawColor = DEFAULT_LIVE_CELL_COLOR,
  activeEditTool = 'pencil',
  stampPattern = null,
  onStampPatternAtCoordinate,
  onPanByDrag,
  generation = 0,
  isDecorative = false,
  onViewportMetricsChange,
}: Props): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const descriptionId = useId();
  const { t } = useTranslation();
  const isPointerDownRef = useRef(false);
  const isGrabPanningRef = useRef(false);
  const lastGrabPointerRef = useRef<{ x: number; y: number } | null>(null);
  const grabRemainderRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const strokeCellColorRef = useRef<string | null>(null);
  const paintedCoordinatesRef = useRef<Set<string>>(new Set());
  const { mode } = useThemeMode();
  const isDark = mode === 'dark';
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [hoveredCell, setHoveredCell] = useState<HoveredCell | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateCanvasSize = () => {
      const nextWidth = Math.max(1, Math.floor(container.clientWidth));
      const nextHeight = Math.max(1, Math.floor(container.clientHeight));

      setCanvasSize((prev) => {
        if (prev.width === nextWidth && prev.height === nextHeight) {
          return prev;
        }

        return { width: nextWidth, height: nextHeight };
      });
    };

    updateCanvasSize();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateCanvasSize);
      return () => {
        window.removeEventListener('resize', updateCanvasSize);
      };
    }

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize();
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  const canvasWidth = canvasSize.width;
  const canvasHeight = canvasSize.height;
  const cellStride = cellSize + CELL_GAP;
  const calculatedGridColumns = Math.max(2, Math.floor(canvasWidth / cellStride));
  const calculatedGridRows = Math.max(2, Math.floor(canvasHeight / cellStride));
  const viewport = useMemo(
    () => ({ columns: calculatedGridColumns, rows: calculatedGridRows, offsetX, offsetY }),
    [calculatedGridColumns, calculatedGridRows, offsetX, offsetY],
  );
  const cursor = useBoardCursor({
    grid,
    viewport,
    pointerCoordinate: hoveredCell?.coordinate ?? null,
    isEditMode,
    activeEditTool,
    activeDrawColor,
    stampPattern,
    onCellPaint,
    onPaintStart,
    onStampPatternAtCoordinate,
    onContextCoordinateRequest,
    onSelectionStart,
    onSelectionChange,
    onSelectionEnd,
    onPanByDrag,
    onHoverCoordinateChange,
  });

  const getCanvasPositionFromCoordinate = useCallback(
    (coordinate: string) => toCanvasCell(coordinate, viewport),
    [viewport],
  );

  function getHoveredCellFromPointer(
    event: React.MouseEvent<HTMLCanvasElement>,
  ): HoveredCell | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;

    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const hit = hitTestCell(x, y, calculatedGridColumns, calculatedGridRows, {
      cellSize,
      gap: CELL_GAP,
    });
    if (!hit) return null;

    return fromCanvasIndices(hit.column, hit.row, viewport);
  }

  function endPaintStroke(): void {
    isPointerDownRef.current = false;
    isGrabPanningRef.current = false;
    lastGrabPointerRef.current = null;
    grabRemainderRef.current = { x: 0, y: 0 };
    strokeCellColorRef.current = null;
    paintedCoordinatesRef.current.clear();
  }

  function paintHoveredCell(nextHoveredCell: HoveredCell | null): void {
    if (!isEditMode || !onCellPaint || !nextHoveredCell) return;

    if (!paintedCoordinatesRef.current.has(nextHoveredCell.coordinate)) {
      paintedCoordinatesRef.current.add(nextHoveredCell.coordinate);
      onCellPaint(nextHoveredCell.coordinate, strokeCellColorRef.current);
    }
  }

  const getStampPreviewCanvasCells = useCallback(
    (nextHoveredCell: HoveredCell): Array<{ rowIndex: number; columnIndex: number }> => {
      if (!stampPattern) return [];

      const target = parseCoordinateKey(nextHoveredCell.coordinate);
      const bounds = getGridBounds(stampPattern);
      if (!target || !bounds) return [];

      const halfCols = Math.floor(calculatedGridColumns / 2);
      const halfRows = Math.floor(calculatedGridRows / 2);
      const anchorX = Math.floor((bounds.minX + bounds.maxX) / 2);
      const anchorY = Math.floor((bounds.minY + bounds.maxY) / 2);
      const deltaX = target.x - anchorX;
      const deltaY = target.y - anchorY;
      const stampCells: Array<{ rowIndex: number; columnIndex: number }> = [];

      for (const coordinate of Object.keys(stampPattern)) {
        const parsed = parseCoordinateKey(coordinate);
        if (!parsed) continue;

        const worldX = parsed.x + deltaX;
        const worldY = parsed.y + deltaY;
        const rowIndex = worldX + halfCols - offsetX;
        const columnIndex = halfRows - 1 - worldY - offsetY;

        if (
          rowIndex < 0 ||
          columnIndex < 0 ||
          rowIndex >= calculatedGridColumns ||
          columnIndex >= calculatedGridRows
        ) {
          continue;
        }

        stampCells.push({ rowIndex, columnIndex });
      }

      return stampCells;
    },
    [stampPattern, calculatedGridColumns, calculatedGridRows, offsetX, offsetY],
  );

  useEffect(() => {
    const handleWindowMouseUp = () => {
      endPaintStroke();
    };

    window.addEventListener('mouseup', handleWindowMouseUp);

    return () => {
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, []);

  useEffect(() => {
    onViewportMetricsChange?.({
      columns: calculatedGridColumns,
      rows: calculatedGridRows,
      offsetX,
      offsetY,
    });
  }, [calculatedGridColumns, calculatedGridRows, offsetX, offsetY, onViewportMetricsChange]);

  useCanvasDrawing({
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
    hoveredCell: cursor.cursorCell ?? hoveredCell,
    cursorCell: cursor.cursorCell,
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
  });

  const handleCanvasMouseDown = (event: React.MouseEvent<HTMLCanvasElement>) => {
    cursor.handlePointerDown();
    if (event.button !== 0) return;
    if (!isEditMode && activeEditTool !== 'grab') return;

    const nextHoveredCell = getHoveredCellFromPointer(event);
    if (activeEditTool === 'grab') {
      isPointerDownRef.current = true;
      isGrabPanningRef.current = true;
      lastGrabPointerRef.current = { x: event.clientX, y: event.clientY };
      grabRemainderRef.current = { x: 0, y: 0 };
      return;
    }

    if (!nextHoveredCell) return;

    if (activeEditTool === 'stamp') {
      if (stampPattern && onPaintStart) {
        onPaintStart();
      }
      onStampPatternAtCoordinate?.(nextHoveredCell.coordinate);
      return;
    }

    if (activeEditTool === 'selection') {
      isPointerDownRef.current = true;
      onSelectionStart?.(nextHoveredCell.coordinate);
      return;
    }

    if (!onCellPaint) return;

    onPaintStart?.();
    isPointerDownRef.current = true;
    strokeCellColorRef.current = activeEditTool === 'eraser' ? null : activeDrawColor;
    paintedCoordinatesRef.current = new Set();
    paintHoveredCell(nextHoveredCell);
  };

  const handleCanvasMouseMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    cursor.handlePointerMove(event.clientX, event.clientY);
    const nextHoveredCell = getHoveredCellFromPointer(event);

    setHoveredCell((previous) => {
      if (previous?.coordinate === nextHoveredCell?.coordinate) {
        return previous;
      }

      return nextHoveredCell;
    });

    onHoverCoordinateChange?.(nextHoveredCell?.coordinate ?? null);

    if (
      isPointerDownRef.current &&
      activeEditTool === 'grab' &&
      isGrabPanningRef.current &&
      lastGrabPointerRef.current
    ) {
      const movementX = event.clientX - lastGrabPointerRef.current.x;
      const movementY = event.clientY - lastGrabPointerRef.current.y;
      const pendingX = movementX + grabRemainderRef.current.x;
      const pendingY = movementY + grabRemainderRef.current.y;
      const deltaCellsX = Math.trunc(pendingX / cellStride);
      const deltaCellsY = Math.trunc(pendingY / cellStride);

      if (deltaCellsX !== 0 || deltaCellsY !== 0) {
        onPanByDrag?.(-deltaCellsX, -deltaCellsY);
      }

      grabRemainderRef.current = {
        x: pendingX - deltaCellsX * cellStride,
        y: pendingY - deltaCellsY * cellStride,
      };
      lastGrabPointerRef.current = { x: event.clientX, y: event.clientY };
      return;
    }

    if (isPointerDownRef.current) {
      if (activeEditTool === 'selection') {
        if (nextHoveredCell) {
          onSelectionChange?.(nextHoveredCell.coordinate);
        }
      } else {
        paintHoveredCell(nextHoveredCell);
      }
    }
  };

  const handleCanvasMouseUp = () => {
    if (activeEditTool === 'selection') {
      onSelectionEnd?.();
    }
    endPaintStroke();
  };

  const handleCanvasContextMenu = (event: React.MouseEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    if (cursor.handleContextMenu(event.timeStamp)) return;

    const nextHoveredCell = getHoveredCellFromPointer(event);
    if (!nextHoveredCell) return;

    setHoveredCell(nextHoveredCell);
    onHoverCoordinateChange?.(nextHoveredCell.coordinate);
    onContextCoordinateRequest?.(nextHoveredCell.coordinate);
  };

  const handleCanvasMouseLeave = () => {
    if (activeEditTool === 'selection') {
      onSelectionEnd?.();
    }
    endPaintStroke();
    setHoveredCell(null);
    onHoverCoordinateChange?.(null);
  };

  const keyboardProps = isDecorative
    ? {}
    : {
        role: 'application',
        'aria-label': t('controls.boardLabel'),
        'aria-describedby': getDescriptionIds(descriptionId),
        tabIndex: 0,
        onKeyDown: cursor.handleKeyDown,
        onFocus: cursor.handleFocus,
        onBlur: cursor.handleBlur,
      };

  return (
    <div className="CanvasGrid" ref={containerRef}>
      <canvas
        ref={canvasRef}
        width={canvasWidth}
        height={canvasHeight}
        className={`canvas-grid-surface${isEditMode || activeEditTool === 'grab' ? ' canvas-grid-surface-editable' : ''}${isEditMode || activeEditTool === 'grab' ? ` canvas-grid-surface-tool-${activeEditTool}` : ''}${isGrabPanningRef.current ? ' canvas-grid-surface-tool-grab-active' : ''}`}
        {...keyboardProps}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onContextMenu={handleCanvasContextMenu}
        onMouseLeave={handleCanvasMouseLeave}
      />
      {!isDecorative && (
        <BoardDescription
          id={descriptionId}
          generation={generation}
          liveCellCount={Object.keys(grid).length}
          cursorCoordinate={cursor.cursorCoordinate}
          isCursorCellAlive={grid[cursor.cursorCoordinate] !== undefined}
          announcement={cursor.announcement}
        />
      )}
    </div>
  );
}

export default CanvasGrid;
