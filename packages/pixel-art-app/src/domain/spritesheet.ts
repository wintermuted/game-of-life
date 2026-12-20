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

/** The largest width or height, in pixels, of a spritesheet that can be edited as a bitmap. */
export const MAX_EDITABLE_SHEET_SIDE = 512;
/** The most named animations one spritesheet can have. */
export const MAX_SHEET_ANIMATIONS = 32;

/** How a spritesheet is divided into equally sized cells, all in pixels. */
export interface SheetGridSettings {
  /** The width of each cell, from 1 to 128. */
  width: number;
  /** The height of each cell, from 1 to 128. */
  height: number;
  /** The space left of the first column and right of the last, from 0 to 4,096. */
  marginX: number;
  /** The space above the first row and below the last, from 0 to 4,096. */
  marginY: number;
  /** The space between columns, from 0 to 4,096. */
  gapX: number;
  /** The space between rows, from 0 to 4,096. */
  gapY: number;
}

/** A spritesheet grid with the cell counts that fit a particular sheet. */
export interface SheetGrid extends SheetGridSettings {
  /** The number of whole cells in each row. */
  columns: number;
  /** The number of whole cells in each column. */
  rows: number;
  /** The width left over inside the margins after the last column, in pixels. */
  unusedX: number;
  /** The height left over inside the margins after the last row, in pixels. */
  unusedY: number;
}

/** Frames sliced from a spritesheet image. */
export interface SheetSelection {
  /** The frames, in cell order, each with {@link DEFAULT_FRAME_DELAY_MS}. */
  frames: PixelFrame[];
  /** Whether any pixel was partly transparent, and so was rounded to opaque or transparent. */
  hasPartialAlpha: boolean;
}

/** A named animation that plays a run of spritesheet cells. */
export interface SheetAnimation {
  /** The normalized display name, unique within the sheet ignoring case. */
  name: string;
  /** The first cell, 1-based. */
  first: number;
  /** The last cell, 1-based and inclusive. */
  last: number;
  /** How long each frame shows, in milliseconds, from 0 to {@link MAX_FRAME_DELAY_MS}. */
  delayMs: number;
  /** How many times the animation plays, up to {@link MAX_PLAYS}; `0` loops forever. */
  plays: number;
}

/** The spritesheet layout stored with a sheet document. */
export interface SheetMetadata {
  /** How the sheet is divided into cells. */
  grid: SheetGridSettings;
  /** The named animations, at most {@link MAX_SHEET_ANIMATIONS}. */
  animations: readonly SheetAnimation[];
}

/** Returns whether an image is small enough to edit as a spritesheet bitmap. */
export function canEditSheet({ width, height }: Pick<PixelImage, 'width' | 'height'>): boolean {
  return (
    isValidDimension(width, MAX_EDITABLE_SHEET_SIDE) &&
    isValidDimension(height, MAX_EDITABLE_SHEET_SIDE)
  );
}

/**
 * Fits grid settings to a spritesheet and counts the whole cells.
 *
 * @param sheetWidth - The sheet width, in pixels.
 * @param sheetHeight - The sheet height, in pixels.
 * @param settings - The cell size, margins and gaps.
 * @throws `Error` if a setting is out of range or no whole cell fits.
 */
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

/**
 * Returns the top-left pixel of a cell. Cell numbers are 1-based, row by row, so the
 * preview and form use the same numbering.
 */
export function sheetCell(grid: SheetGrid, cell: number): { x: number; y: number } {
  return {
    x: grid.marginX + ((cell - 1) % grid.columns) * (grid.width + grid.gapX),
    y: grid.marginY + Math.floor((cell - 1) / grid.columns) * (grid.height + grid.gapY),
  };
}

/**
 * Returns the 1-based number of the cell that contains a sheet pixel, or `null` if the
 * pixel is in a margin or gap or outside the grid.
 */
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

/**
 * Slices a run of cells from decoded sheet pixels into frames. Pixels with alpha under 128
 * become transparent and the rest opaque.
 *
 * @param image - The decoded RGBA sheet pixels.
 * @param grid - The grid fitted to the sheet.
 * @param first - The first cell, 1-based.
 * @param last - The last cell, 1-based and inclusive.
 * @throws `Error` if the cells are out of order or range, or are more frames than fit.
 */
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

/**
 * Returns the 1-based cell numbers from `first` to `last`, inclusive.
 *
 * @throws `Error` if the cells are out of order or range, or are more frames than
 * {@link maxFramesFor} allows at the cell size.
 */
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

/**
 * Reads a rectangle of RGBA pixels as a frame. Pixels with alpha under 128 become
 * transparent and the rest opaque.
 *
 * @returns The frame, and whether any pixel was partly transparent.
 */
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

/**
 * Reads a whole decoded sheet as one frame, like {@link sliceSheet} does for cells.
 *
 * @returns The frame, and whether any pixel was partly transparent.
 */
export function readSheetBitmap(image: ImageData): { frame: PixelFrame; hasPartialAlpha: boolean } {
  return readSheetRegion(image, 0, 0, image.width, image.height);
}

/**
 * Cuts an animation's cells out of a sheet bitmap, each frame with the animation's delay.
 *
 * @throws `Error` if the animation's cells are out of order or range, or too many.
 */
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

/**
 * Returns a value as a plain object with only allowed keys.
 *
 * @param value - The value to check.
 * @param keys - The allowed keys. Missing keys are not an error.
 * @param label - The name used in error messages.
 * @throws `Error` if the value is not a plain object or has a key outside `keys`.
 */
function readRecord(value: unknown, keys: string[], label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error(`${label} must be an object.`);
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !keys.includes(key)))
    throw new Error(`${label} has an unknown field.`);
  return record;
}

/**
 * Checks a raw value as a spritesheet animation that fits a grid.
 *
 * @throws `Error` with a user-facing message if any field is missing or invalid.
 */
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

/**
 * Checks raw spritesheet metadata against a sheet of a given size.
 *
 * @param value - The raw `sheet` field of a document.
 * @param width - The sheet width, in pixels.
 * @param height - The sheet height, in pixels.
 * @returns The metadata, with only the grid settings (not the fitted counts).
 * @throws `Error` with a user-facing message if the grid or any animation is invalid, there
 * are too many animations or two share a name ignoring case.
 */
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
