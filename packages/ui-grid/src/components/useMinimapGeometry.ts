import { useMemo, useRef } from 'react';
import { LifeGrid } from '@game-of-life/core';

/** The width and height of the minimap, in SVG pixels. */
export const MINIMAP_SIZE = 152;
/** The space inside the minimap's edges, in SVG pixels. */
export const MINIMAP_PADDING = 6;
const MINIMAP_MAX_HALF_WORLD = 500;
const MINIMAP_ZOOM_FACTOR = 8 / 3;
const MINIMAP_FOLLOW_PADDING = 2;
const MAX_MINIMAP_COORDINATE = 1000000;

/** A board position parsed from an `"x,y"` coordinate key. */
interface ParsedCoordinate {
  /** The column, increasing to the right. */
  x: number;
  /** The row, increasing upward. */
  y: number;
}

/** An inclusive rectangle of board coordinates. */
interface Bounds {
  /** The leftmost column. */
  minX: number;
  /** The rightmost column. */
  maxX: number;
  /** The bottom row. */
  minY: number;
  /** The top row. */
  maxY: number;
}

/** The size and pan position of the visible part of the board. */
export interface ViewportMetrics {
  /** The number of cell columns that fit on the canvas. */
  columns: number;
  /** The number of cell rows that fit on the canvas. */
  rows: number;
  /** The horizontal pan, in cells. Positive values move the view right. */
  offsetX: number;
  /** The vertical pan, in cells. Positive values move the view down. */
  offsetY: number;
}

/** The board position at the middle of the minimap. */
interface MinimapCenter {
  /** The column, in cells. May be fractional. */
  x: number;
  /** The row, in cells. May be fractional. */
  y: number;
}

/** The layout of the minimap: what part of the board it shows and where. */
interface MinimapGeometry {
  /** Converts a board position to minimap SVG pixels. */
  worldToMiniMap: (x: number, y: number) => { miniX: number; miniY: number };
  /** The part of the board the minimap shows. */
  contentBounds: Bounds;
  /** The number of SVG pixels per board cell. */
  scale: number;
  /** The size of a live cell's square on the minimap, at least 1 pixel. */
  cellPixelSize: number;
  /** The left edge of the viewport outline, in SVG pixels. */
  viewportX: number;
  /** The top edge of the viewport outline, in SVG pixels. */
  viewportY: number;
  /** The width of the viewport outline, in SVG pixels. */
  viewportWidth: number;
  /** The height of the viewport outline, in SVG pixels. */
  viewportHeight: number;
}

/**
 * Parses an `"x,y"` coordinate key into numbers.
 *
 * @returns The position, or `null` if either part is not a safe integer or
 * is more than 1,000,000 cells from the origin.
 */
export function parseCoordinateKey(coordinate: string): ParsedCoordinate | null {
  const [xString, yString] = coordinate.split(',');
  const x = Number(xString);
  const y = Number(yString);

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) {
    return null;
  }

  if (Math.abs(x) > MAX_MINIMAP_COORDINATE || Math.abs(y) > MAX_MINIMAP_COORDINATE) {
    return null;
  }

  return { x, y };
}

/** Returns the smallest rectangle around a grid's cells, or `null` if empty. */
function getGridBounds(grid: LifeGrid): Bounds | null {
  const coordinates = Object.keys(grid)
    .map(parseCoordinateKey)
    .filter((entry): entry is ParsedCoordinate => entry !== null);

  if (coordinates.length === 0) return null;

  return coordinates.reduce(
    (bounds, coordinate) => ({
      minX: Math.min(bounds.minX, coordinate.x),
      maxX: Math.max(bounds.maxX, coordinate.x),
      minY: Math.min(bounds.minY, coordinate.y),
      maxY: Math.max(bounds.maxY, coordinate.y),
    }),
    {
      minX: coordinates[0].x,
      maxX: coordinates[0].x,
      minY: coordinates[0].y,
      maxY: coordinates[0].y,
    },
  );
}

/**
 * Returns the minimap layout for a board and viewport.
 *
 * The minimap follows the viewport and grows to fit live cells, up to 500
 * cells on each side of its center. Its bounds stay fixed until the viewport
 * changes, so they don't jump while the simulation runs.
 *
 * @param gameStatus - The live cells, keyed by `"x,y"` board coordinates.
 * @param viewportMetrics - The visible part of the board, or `null` before
 * the canvas has been measured.
 * @returns The layout, or `null` when `viewportMetrics` is `null`.
 */
export default function useMinimapGeometry(
  gameStatus: LifeGrid,
  viewportMetrics: ViewportMetrics | null,
): MinimapGeometry | null {
  const miniMapBoundsRef = useRef<Bounds | null>(null);
  const miniMapCenterRef = useRef<MinimapCenter>({ x: 0, y: 0 });
  const miniMapBoundsViewportKeyRef = useRef<string | null>(null);
  return useMemo((): MinimapGeometry | null => {
    if (!viewportMetrics) return null;

    const viewportKey = `${viewportMetrics.columns}:${viewportMetrics.rows}:${viewportMetrics.offsetX}:${viewportMetrics.offsetY}`;

    const halfCols = Math.floor(viewportMetrics.columns / 2);
    const halfRows = Math.floor(viewportMetrics.rows / 2);

    const viewportBounds: Bounds = {
      minX: -halfCols + viewportMetrics.offsetX,
      maxX: -halfCols + viewportMetrics.offsetX + viewportMetrics.columns - 1,
      minY: halfRows - viewportMetrics.offsetY - viewportMetrics.rows,
      maxY: halfRows - 1 - viewportMetrics.offsetY,
    };

    const liveBounds = getGridBounds(gameStatus);
    const viewportCenterX = (viewportBounds.minX + viewportBounds.maxX) / 2;
    const viewportCenterY = (viewportBounds.minY + viewportBounds.maxY) / 2;

    const viewportHalfWidth = viewportMetrics.columns / 2;
    const viewportHalfHeight = viewportMetrics.rows / 2;

    const minHalfWidthFromViewport = Math.min(
      Math.ceil(viewportHalfWidth * MINIMAP_ZOOM_FACTOR) + MINIMAP_FOLLOW_PADDING,
      MINIMAP_MAX_HALF_WORLD,
    );
    const minHalfHeightFromViewport = Math.min(
      Math.ceil(viewportHalfHeight * MINIMAP_ZOOM_FACTOR) + MINIMAP_FOLLOW_PADDING,
      MINIMAP_MAX_HALF_WORLD,
    );

    const applyFollowAxis = (
      currentCenter: number,
      viewportCenter: number,
      halfWorld: number,
      viewportHalf: number,
    ): number => {
      const visibleHalfWorld = Math.max(viewportHalf, halfWorld / MINIMAP_ZOOM_FACTOR);
      const followThreshold = Math.max(0, visibleHalfWorld - viewportHalf - MINIMAP_FOLLOW_PADDING);

      if (viewportCenter > currentCenter + followThreshold) {
        return viewportCenter - followThreshold;
      }

      if (viewportCenter < currentCenter - followThreshold) {
        return viewportCenter + followThreshold;
      }

      return currentCenter;
    };

    const previousCenter = miniMapCenterRef.current;
    let nextCenterX = applyFollowAxis(
      previousCenter.x,
      viewportCenterX,
      minHalfWidthFromViewport,
      viewportHalfWidth,
    );
    let nextCenterY = applyFollowAxis(
      previousCenter.y,
      viewportCenterY,
      minHalfHeightFromViewport,
      viewportHalfHeight,
    );

    const minHalfWidthFromLiveRaw = liveBounds
      ? Math.ceil(
          Math.max(
            Math.abs(liveBounds.minX - nextCenterX),
            Math.abs(liveBounds.maxX - nextCenterX),
          ),
        )
      : 0;
    const minHalfHeightFromLiveRaw = liveBounds
      ? Math.ceil(
          Math.max(
            Math.abs(liveBounds.minY - nextCenterY),
            Math.abs(liveBounds.maxY - nextCenterY),
          ),
        )
      : 0;

    const minHalfWidthFromLive = Math.min(minHalfWidthFromLiveRaw, MINIMAP_MAX_HALF_WORLD);
    const minHalfHeightFromLive = Math.min(minHalfHeightFromLiveRaw, MINIMAP_MAX_HALF_WORLD);

    const halfWorldWidth = Math.max(minHalfWidthFromViewport, minHalfWidthFromLive) + 2;
    const halfWorldHeight = Math.max(minHalfHeightFromViewport, minHalfHeightFromLive) + 2;

    nextCenterX = applyFollowAxis(nextCenterX, viewportCenterX, halfWorldWidth, viewportHalfWidth);
    nextCenterY = applyFollowAxis(
      nextCenterY,
      viewportCenterY,
      halfWorldHeight,
      viewportHalfHeight,
    );
    miniMapCenterRef.current = { x: nextCenterX, y: nextCenterY };

    const nextContentBounds: Bounds = {
      minX: nextCenterX - halfWorldWidth,
      maxX: nextCenterX + halfWorldWidth,
      minY: nextCenterY - halfWorldHeight,
      maxY: nextCenterY + halfWorldHeight,
    };

    if (!miniMapBoundsRef.current || miniMapBoundsViewportKeyRef.current !== viewportKey) {
      miniMapBoundsRef.current = nextContentBounds;
      miniMapBoundsViewportKeyRef.current = viewportKey;
    }

    const contentBounds = miniMapBoundsRef.current;
    if (!contentBounds) return null;

    const worldWidth = Math.max(1, contentBounds.maxX - contentBounds.minX);
    const worldHeight = Math.max(1, contentBounds.maxY - contentBounds.minY);
    const drawableSize = MINIMAP_SIZE - MINIMAP_PADDING * 2;
    const baseScale = Math.min(drawableSize / worldWidth, drawableSize / worldHeight);
    const scale = Math.max(0.0001, baseScale * MINIMAP_ZOOM_FACTOR);
    const scaledWorldWidth = worldWidth * scale;
    const scaledWorldHeight = worldHeight * scale;
    const contentOffsetX = MINIMAP_PADDING + (drawableSize - scaledWorldWidth) / 2;
    const contentOffsetY = MINIMAP_PADDING + (drawableSize - scaledWorldHeight) / 2;

    const worldToMiniMap = (x: number, y: number): { miniX: number; miniY: number } => {
      const miniX = contentOffsetX + (x - contentBounds.minX) * scale;
      const miniY = contentOffsetY + (contentBounds.maxY - y) * scale;
      return { miniX, miniY };
    };

    const cellPixelSize = Math.max(1, Math.floor(scale));

    // Viewport outline: map the actual viewport bounds to minimap coordinates
    // This ensures the outline is positioned correctly even when panned away from center
    const halfViewportWidth = viewportMetrics.columns / 2;
    const halfViewportHeight = viewportMetrics.rows / 2;

    // Map viewport corners to minimap
    const viewportTopLeft = worldToMiniMap(
      viewportCenterX - halfViewportWidth,
      viewportCenterY + halfViewportHeight,
    );
    const viewportBottomRight = worldToMiniMap(
      viewportCenterX + halfViewportWidth,
      viewportCenterY - halfViewportHeight,
    );

    const viewportOutlineX = viewportTopLeft.miniX;
    const viewportOutlineY = viewportTopLeft.miniY;
    const outlineWidth = viewportBottomRight.miniX - viewportTopLeft.miniX;
    const outlineHeight = viewportBottomRight.miniY - viewportTopLeft.miniY;

    return {
      worldToMiniMap,
      contentBounds,
      scale,
      cellPixelSize,
      viewportX: viewportOutlineX,
      viewportY: viewportOutlineY,
      viewportWidth: outlineWidth,
      viewportHeight: outlineHeight,
    };
  }, [gameStatus, viewportMetrics]);
}
