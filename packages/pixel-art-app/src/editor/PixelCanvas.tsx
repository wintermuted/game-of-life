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

export interface PixelPoint {
  x: number;
  y: number;
}

interface Props {
  image: PixelImage;
  // Drawn faintly behind transparent pixels (onion skin); never part of the artwork.
  onion?: PixelImage | null;
  zoom: number;
  cursor: PixelPoint;
  isDark: boolean;
  view: ViewSettings;
  onStrokeStart: () => void;
  onStrokePaint: (points: PixelPoint[]) => void;
  onStrokeEnd: () => void;
  onCursorChange: (point: PixelPoint) => void;
}

const ONION_ALPHA = 0.3;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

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
}: Props): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastCellRef = useRef<CellIndex | null>(null);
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
    event.preventDefault();
    event.currentTarget.closest<HTMLElement>('[tabindex]')?.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    onStrokeStart();
    lastCellRef.current = null;
    paintTo(strokeCell(event));
    const hovered = hoveredPixel(event);
    if (hovered) onCursorChange(hovered);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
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
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onContextMenu={(event) => event.preventDefault()}
    />
  );
}
