import { useEffect, useRef } from 'react';
import { getCellColor, LifeGrid } from '@game-of-life/core';
import { useThemeMode, ColorPalette } from '@game-of-life/ui';

/** Props for {@link PatternPreview}. */
interface Props {
  /** The pattern's cells. Only the background is drawn when empty. */
  grid: LifeGrid;
  /** The width and height of the preview, in pixels. Defaults to `60`. */
  size?: number;
  /**
   * The color palette. Its dead cell color, for the theme, fills the background, and its live
   * cell color draws a cell whose value isn't a color. Other cells keep their own colors.
   */
  palette: ColorPalette;
}

/**
 * Shows a pattern as a small square canvas, scaled and centered to fit, on the
 * palette's dead cell color for the light or dark theme.
 *
 * Cells are drawn at least 2 pixels wide, so large patterns may overflow.
 */
function PatternPreview({ grid, size = 60, palette }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { mode } = useThemeMode();
  const isDark = mode === 'dark';
  const backgroundColor = isDark ? palette.deadCellDark : palette.deadCell;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, size, size);

    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, size, size);

    // Find the bounds of the pattern
    const coordinates = Object.keys(grid);
    if (coordinates.length === 0) return;

    const points = coordinates.map((coord) => {
      const [x, y] = coord.split(',').map(Number);
      return { x, y };
    });

    const minX = Math.min(...points.map((p) => p.x));
    const maxX = Math.max(...points.map((p) => p.x));
    const minY = Math.min(...points.map((p) => p.y));
    const maxY = Math.max(...points.map((p) => p.y));

    const patternWidth = maxX - minX + 1;
    const patternHeight = maxY - minY + 1;

    // Calculate cell size to fit the pattern with padding
    const padding = 4;
    const availableSize = size - 2 * padding;
    const maxDimension = Math.max(patternWidth, patternHeight);
    const calculatedCellSize = Math.floor(availableSize / maxDimension);
    // Ensure minimum cell size of 2 pixels for visibility
    const cellSize = Math.max(2, calculatedCellSize);

    // Center the pattern
    const offsetX = padding + (availableSize - patternWidth * cellSize) / 2;
    const offsetY = padding + (availableSize - patternHeight * cellSize) / 2;

    // Draw the cells
    points.forEach(({ x, y }) => {
      const drawX = offsetX + (x - minX) * cellSize;
      const drawY = offsetY + (y - minY) * cellSize;

      const cellColor = grid[`${x},${y}`];
      ctx.fillStyle = getCellColor(cellColor, palette.liveCell);
      // Ensure at least 1px cell size is drawn
      const renderSize = Math.max(1, cellSize - 1);
      ctx.fillRect(drawX, drawY, renderSize, renderSize);
    });
  }, [grid, size, backgroundColor, palette.liveCell]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{
        border: `1px solid ${isDark ? '#30363d' : '#d0d7de'}`,
        borderRadius: '4px',
        backgroundColor,
      }}
    />
  );
}

export default PatternPreview;
