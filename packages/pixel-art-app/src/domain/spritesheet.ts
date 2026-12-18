import type { Pixel, PixelFrame, PixelImage } from './document';
import {
  DEFAULT_FRAME_DELAY_MS,
  MAX_FRAME_DELAY_MS,
  MAX_NAME_LENGTH,
  MAX_PLAYS,
  isFrameDelay,
  isValidDimension,
  maxFramesFor,
  normalizeName,
} from './documentLimits';

export const MAX_EDITABLE_SHEET_SIDE = 512;
export const MAX_SHEET_ANIMATIONS = 32;

export interface SheetGridSettings {
  width: number;
  height: number;
  marginX: number;
  marginY: number;
  gapX: number;
  gapY: number;
}

export interface SheetGrid extends SheetGridSettings {
  columns: number;
  rows: number;
  unusedX: number;
  unusedY: number;
}

export interface SheetSelection {
  frames: PixelFrame[];
  hasPartialAlpha: boolean;
}

export interface SheetAnimation {
  name: string;
  first: number;
  last: number;
  delayMs: number;
  plays: number;
}

export interface SheetMetadata {
  grid: SheetGridSettings;
  animations: readonly SheetAnimation[];
}

export function canEditSheet({ width, height }: Pick<PixelImage, 'width' | 'height'>): boolean {
  return (
    isValidDimension(width, MAX_EDITABLE_SHEET_SIDE) &&
    isValidDimension(height, MAX_EDITABLE_SHEET_SIDE)
  );
}

export function makeSheetGrid(
  sheetWidth: number,
  sheetHeight: number,
  settings: SheetGridSettings,
): SheetGrid {
  const { width, height, marginX, marginY, gapX, gapY } = settings;
  if (!isValidDimension(width) || !isValidDimension(height))
    throw new Error('Frame width and height must each be 1–128 pixels.');
  if (
    ![marginX, marginY, gapX, gapY].every(
      (value) => Number.isInteger(value) && value >= 0 && value <= 4096,
    )
  )
    throw new Error('Margins and spacing must be whole numbers from 0 to 4,096.');
  const usableWidth = sheetWidth - 2 * marginX;
  const usableHeight = sheetHeight - 2 * marginY;
  const columns = Math.floor((usableWidth + gapX) / (width + gapX));
  const rows = Math.floor((usableHeight + gapY) / (height + gapY));
  if (columns < 1 || rows < 1)
    throw new Error('No complete frames fit. Reduce the frame size or margins.');
  return {
    ...settings,
    columns,
    rows,
    unusedX: usableWidth - (columns * (width + gapX) - gapX),
    unusedY: usableHeight - (rows * (height + gapY) - gapY),
  };
}

// Cell numbers are one-based so the preview and form use the same numbering.
export function sheetCell(grid: SheetGrid, cell: number): { x: number; y: number } {
  return {
    x: grid.marginX + ((cell - 1) % grid.columns) * (grid.width + grid.gapX),
    y: grid.marginY + Math.floor((cell - 1) / grid.columns) * (grid.height + grid.gapY),
  };
}

export function sheetCellAt(grid: SheetGrid, x: number, y: number): number | null {
  const localX = x - grid.marginX;
  const localY = y - grid.marginY;
  const strideX = grid.width + grid.gapX;
  const strideY = grid.height + grid.gapY;
  const column = Math.floor(localX / strideX);
  const row = Math.floor(localY / strideY);
  if (
    column < 0 ||
    row < 0 ||
    column >= grid.columns ||
    row >= grid.rows ||
    localX % strideX >= grid.width ||
    localY % strideY >= grid.height
  )
    return null;
  return row * grid.columns + column + 1;
}

export function sliceSheet(
  image: Pick<ImageData, 'width' | 'data'>,
  grid: SheetGrid,
  first: number,
  last: number,
): SheetSelection {
  const frames: PixelFrame[] = [];
  let hasPartialAlpha = false;
  for (const cell of sheetRange(grid, first, last)) {
    const { x, y } = sheetCell(grid, cell);
    const region = readSheetRegion(image, x, y, grid.width, grid.height);
    frames.push(region.frame);
    hasPartialAlpha ||= region.hasPartialAlpha;
  }
  return { frames, hasPartialAlpha };
}

function sheetRange(grid: SheetGrid, first: number, last: number): number[] {
  if (
    !Number.isInteger(first) ||
    !Number.isInteger(last) ||
    first < 1 ||
    last < first ||
    last > grid.columns * grid.rows
  )
    throw new Error(
      `Choose a first and last cell in order, from 1 to ${grid.columns * grid.rows}.`,
    );
  const maxFrames = maxFramesFor(grid);
  if (last - first + 1 > maxFrames)
    throw new Error(`Select at most ${maxFrames} frames at this size.`);

  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

function readSheetRegion(
  image: Pick<ImageData, 'width' | 'data'>,
  startX: number,
  startY: number,
  width: number,
  height: number,
): { frame: PixelFrame; hasPartialAlpha: boolean } {
  const pixels: Pixel[] = [];
  let hasPartialAlpha = false;
  for (let y = startY; y < startY + height; y++) {
    for (let x = startX; x < startX + width; x++) {
      const index = (y * image.width + x) * 4;
      const alpha = image.data[index + 3];
      if (alpha > 0 && alpha < 255) hasPartialAlpha = true;
      const rgb = (image.data[index] << 16) | (image.data[index + 1] << 8) | image.data[index + 2];
      pixels.push(alpha < 128 ? null : `#${rgb.toString(16).padStart(6, '0')}`);
    }
  }
  return { frame: { pixels, delayMs: DEFAULT_FRAME_DELAY_MS }, hasPartialAlpha };
}

export function readSheetBitmap(image: ImageData): { frame: PixelFrame; hasPartialAlpha: boolean } {
  return readSheetRegion(image, 0, 0, image.width, image.height);
}

export function sheetAnimationFrames(
  image: PixelImage,
  grid: SheetGrid,
  animation: SheetAnimation,
): PixelFrame[] {
  return sheetRange(grid, animation.first, animation.last).map((cell) => {
    const { x, y } = sheetCell(grid, cell);
    const pixels: Pixel[] = [];
    for (let row = y; row < y + grid.height; row++) {
      const start = row * image.width + x;
      pixels.push(...image.pixels.slice(start, start + grid.width));
    }
    return { pixels, delayMs: animation.delayMs };
  });
}

function readRecord(value: unknown, keys: string[], label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error(`${label} must be an object.`);
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !keys.includes(key)))
    throw new Error(`${label} has an unknown field.`);
  return record;
}

export function readSheetAnimation(value: unknown, grid: SheetGrid): SheetAnimation {
  const { name, first, last, delayMs, plays } = readRecord(
    value,
    ['name', 'first', 'last', 'delayMs', 'plays'],
    'Spritesheet animation',
  );
  if (
    typeof name !== 'string' ||
    name !== normalizeName(name) ||
    name.length === 0 ||
    name.length > MAX_NAME_LENGTH
  )
    throw new Error(`Use an animation name with 1–${MAX_NAME_LENGTH} characters.`);
  if (typeof first !== 'number' || typeof last !== 'number')
    throw new Error('Choose a first and last cell.');
  sheetRange(grid, first, last);
  if (!isFrameDelay(delayMs))
    throw new Error(`Use a frame delay of 0–${MAX_FRAME_DELAY_MS.toLocaleString()} ms.`);
  if (typeof plays !== 'number' || !Number.isInteger(plays) || plays < 0 || plays > MAX_PLAYS)
    throw new Error(`Use a play count of 0–${MAX_PLAYS.toLocaleString()} (0 loops forever).`);
  return { name, first, last, delayMs, plays };
}

export function readSheetMetadata(value: unknown, width: number, height: number): SheetMetadata {
  const { grid, animations } = readRecord(value, ['grid', 'animations'], 'Spritesheet');
  const {
    width: cellWidth,
    height: cellHeight,
    marginX,
    marginY,
    gapX,
    gapY,
  } = readRecord(
    grid,
    ['width', 'height', 'marginX', 'marginY', 'gapX', 'gapY'],
    'Spritesheet grid',
  );
  if (
    typeof cellWidth !== 'number' ||
    typeof cellHeight !== 'number' ||
    typeof marginX !== 'number' ||
    typeof marginY !== 'number' ||
    typeof gapX !== 'number' ||
    typeof gapY !== 'number'
  )
    throw new Error('Spritesheet grid settings must be numbers.');
  const settings = { width: cellWidth, height: cellHeight, marginX, marginY, gapX, gapY };
  const validatedGrid = makeSheetGrid(width, height, settings);
  if (!Array.isArray(animations) || animations.length > MAX_SHEET_ANIMATIONS)
    throw new Error(`Use at most ${MAX_SHEET_ANIMATIONS} spritesheet animations.`);
  const clips = Array.from(animations, (clip) => readSheetAnimation(clip, validatedGrid));
  if (new Set(clips.map(({ name }) => name.toLowerCase())).size !== clips.length)
    throw new Error('Animation names must be distinct.');
  return { grid: settings, animations: clips };
}
