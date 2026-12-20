import { useEffect, useMemo, useRef } from 'react';
import {
  CellIndex,
  fillCell,
  getCellStride,
  getCellsAlongLine,
  hitTestCell,
} from '@game-of-life/ui-grid/canvas';
import { PixelImage } from '../domain';
import { ViewSettings, backdropColor, getPixelLayout } from './view';

/** A pixel position in an image, in 0-based columns and rows from the top-left corner. */
export interface PixelPoint {
  /** The column, 0-based. */
  x: number;
  /** The row, 0-based. */
  y: number;
}

/**
 * Called while the user drags across the canvas in selection mode.
 *
 * - `start`: the pixel where the drag began.
 * - `end`: the pixel under the pointer, or `null` when it is outside the image or the drag was
 *   cancelled.
 * - `phase`: `move` while dragging, `end` when the pointer is released, `cancel` when the drag
 *   is interrupted.
 */
export type PixelDrag = (
  start: PixelPoint,
  end: PixelPoint | null,
  phase: 'move' | 'end' | 'cancel',
) => void;

/** Props for {@link PixelCanvas}. */
interface Props {
  /** The image to draw. */
  image: PixelImage;
  /**
   * An image drawn faintly behind transparent pixels (onion skin); never part of the artwork.
   * Defaults to `null`, which draws none.
   */
  onion?: PixelImage | null;
  /** The size of one image pixel on screen, in CSS pixels. */
  zoom: number;
  /** The keyboard cursor's pixel, drawn as an outline. */
  cursor: PixelPoint;
  /** Whether the dark theme is active, which picks the grid, cursor and checkerboard colors. */
  isDark: boolean;
  /** The editor's display settings for the backdrop and grid lines. */
  view: ViewSettings;
  /** Called when the user presses the primary button to start painting. */
  onStrokeStart: () => void;
  /**
   * Called as a stroke moves, with the in-bounds pixels along the line from the last painted
   * pixel, so fast movements leave no gaps.
   */
  onStrokePaint: (points: PixelPoint[]) => void;
  /** Called when a stroke ends because the pointer was released, cancelled or lost. */
  onStrokeEnd: () => void;
  /** Called when the pixel under the pointer changes, with that pixel. */
  onCursorChange: (point: PixelPoint) => void;
  /**
   * Called when the user clicks a pixel without dragging, with that pixel. When set, the canvas
   * is in selection mode and pointer presses select instead of painting.
   */
  onPickPixel?: (point: PixelPoint) => void;
  /**
   * Called while the user drags at least 4 CSS pixels in selection mode. Only used when
   * `onPickPixel` is set.
   */
  onDragPixels?: PixelDrag;
}

/** The opacity of onion-skin pixels, from `0` to `1`. */
const ONION_ALPHA = 0.3;

/** Limits a value to a range, inclusive at both ends. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Shows an image as a zoomed pixel grid and lets the user paint on it with the pointer, or pick
 * and drag-select pixels in selection mode.
 */
export default function PixelCanvas({
  image,
  onion = null,
  zoom,
  cursor,
  isDark,
  view,
  onStrokeStart,
  onStrokePaint,
  onStrokeEnd,
  onCursorChange,
  onPickPixel,
  onDragPixels,
}: Props): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastCellRef = useRef<CellIndex | null>(null);
  const selectionRef = useRef<{
    id: number;
    start: PixelPoint;
    clientX: number;
    clientY: number;
    moved: boolean;
  } | null>(null);
  const width = image.width * zoom;
  const height = image.height * zoom;
  const layout = useMemo(() => getPixelLayout(zoom, view.gridLines), [zoom, view.gridLines]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    if (layout.gap > 0) {
      ctx.fillStyle = isDark ? '#161b22' : '#c4c9d0';
      ctx.fillRect(0, 0, width, height);
    }
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const own = image.pixels[y * image.width + x];
        // The backdrop behind transparent pixels is never part of the artwork.
        const color = own ?? backdropColor(view, isDark, x, y);
        if (color) fillCell(ctx, x, y, color, layout);
        else if (layout.gap > 0)
          ctx.clearRect(x * zoom, y * zoom, layout.cellSize, layout.cellSize);
        const ghost = own ? null : onion?.pixels[y * image.width + x];
        if (ghost) {
          ctx.globalAlpha = ONION_ALPHA;
          fillCell(ctx, x, y, ghost, layout);
          ctx.globalAlpha = 1;
        }
      }
    }
    ctx.strokeStyle = isDark ? '#ffd76e' : '#0b57d0';
    ctx.lineWidth = 2;
    const outline = Math.max(1, zoom - 2);
    ctx.strokeRect(cursor.x * zoom + 1, cursor.y * zoom + 1, outline, outline);
  }, [image, onion, zoom, cursor, isDark, view, layout, width, height]);

  function toCanvasPoint(event: { clientX: number; clientY: number }): PixelPoint {
    const canvas = canvasRef.current as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? width / rect.width : 1;
    const scaleY = rect.height > 0 ? height / rect.height : 1;
    return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
  }

  function hoveredPixel(event: { clientX: number; clientY: number }): PixelPoint | null {
    const point = toCanvasPoint(event);
    const hit = hitTestCell(point.x, point.y, image.width, image.height, layout);
    return hit ? { x: hit.column, y: hit.row } : null;
  }

  function strokeCell(event: { clientX: number; clientY: number }): CellIndex {
    const point = toCanvasPoint(event);
    const stride = getCellStride(layout);
    // Captured pointers can leave the canvas; clamp just outside so lines stay short.
    return {
      column: clamp(Math.floor(point.x / stride), -1, image.width),
      row: clamp(Math.floor(point.y / stride), -1, image.height),
    };
  }

  function selectionPixel(event: React.PointerEvent<HTMLCanvasElement>): PixelPoint | null {
    const { column, row } = strokeCell(event);
    return column >= 0 && column < image.width && row >= 0 && row < image.height
      ? { x: column, y: row }
      : null;
  }

  function paintTo(cell: CellIndex): void {
    const from = lastCellRef.current ?? cell;
    lastCellRef.current = cell;
    onStrokePaint(
      getCellsAlongLine(from, cell)
        .filter(
          ({ column, row }) =>
            column >= 0 && row >= 0 && column < image.width && row < image.height,
        )
        .map(({ column, row }) => ({ x: column, y: row })),
    );
  }

  function finish(): void {
    if (!lastCellRef.current) return;
    lastCellRef.current = null;
    onStrokeEnd();
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    if (onPickPixel) {
      const start = selectionPixel(event);
      if (!start || selectionRef.current) return;
      event.preventDefault();
      event.currentTarget.closest<HTMLElement>('[tabindex]')?.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture?.(event.pointerId);
      selectionRef.current = {
        id: event.pointerId,
        start,
        clientX: event.clientX,
        clientY: event.clientY,
        moved: false,
      };
      return;
    }
    event.preventDefault();
    event.currentTarget.closest<HTMLElement>('[tabindex]')?.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    onStrokeStart();
    lastCellRef.current = null;
    paintTo(strokeCell(event));
    const hovered = hoveredPixel(event);
    if (hovered) onCursorChange(hovered);
  };

  function updateSelection(
    event: React.PointerEvent<HTMLCanvasElement>,
    phase: 'move' | 'end' | 'cancel',
  ): void {
    const gesture = selectionRef.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    if (phase !== 'move') selectionRef.current = null;
    const end = phase === 'cancel' ? null : selectionPixel(event);
    gesture.moved ||=
      Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) >= 4;
    if (gesture.moved || phase === 'cancel') {
      onDragPixels?.(gesture.start, end, phase);
    } else if (phase === 'end' && end) {
      onCursorChange(end);
      onPickPixel?.(end);
    }
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (selectionRef.current) {
      updateSelection(event, 'move');
      return;
    }
    if (lastCellRef.current) {
      const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const sample of samples.length > 0 ? samples : [event]) paintTo(strokeCell(sample));
    }
    const hovered = hoveredPixel(event);
    if (hovered && (hovered.x !== cursor.x || hovered.y !== cursor.y)) onCursorChange(hovered);
  };

  return (
    <canvas
      ref={canvasRef}
      className="pixel-canvas"
      width={width}
      height={height}
      style={{ width, height }}
      data-testid="pixel-canvas"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => {
        updateSelection(event, 'end');
        finish();
      }}
      onPointerCancel={(event) => {
        updateSelection(event, 'cancel');
        finish();
      }}
      onLostPointerCapture={(event) => {
        updateSelection(event, 'cancel');
        finish();
      }}
      onContextMenu={(event) => event.preventDefault()}
    />
  );
}
