import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Alert, Button, FieldGroup, Input, Select } from '@wintermuted/ui-react';
import {
  DEFAULT_FRAME_DELAY_MS,
  MAX_FRAME_DELAY_MS,
  MAX_NAME_LENGTH,
  MAX_PLAYS,
  PIXEL_DOCUMENT_FORMAT,
  PIXEL_DOCUMENT_VERSION,
  PixelDocument,
  isFrameDelay,
  normalizeName,
} from '../domain';
import {
  MAX_EDITABLE_SHEET_SIDE,
  SheetGrid,
  SheetGridSettings,
  SheetSelection,
  canEditSheet,
  makeSheetGrid,
  readSheetBitmap,
  sliceSheet,
} from '../domain/spritesheet';
import { decodeSpritesheet } from '../storage/spritesheetPng';
import AssetAttribution from './AssetAttribution';
import { SheetNumberField as NumberField } from './SheetFields';
import SpritesheetPreview from './SpritesheetPreview';
import { SPRITESHEET_SAMPLES, SpritesheetSample } from './spritesheetSamples';
import { useSheetRange, wholeNumber } from './useSheetRange';
import './spritesheet.css';

/** Props for {@link SpritesheetImport}. */
interface Props {
  /** Called with the artwork to open when the user imports; returns whether it was opened. */
  onImport: (artwork: Omit<PixelDocument, 'id'>) => boolean;
  /** Called when the user cancels, or after an import is opened. */
  onClose: () => void;
}

/** The grid field text a new import starts with: 16 × 16 px cells, no margins or gaps. */
const INITIAL_GRID = {
  width: '16',
  height: '16',
  marginX: '0',
  marginY: '0',
  gapX: '0',
  gapY: '0',
};

/** Returns an error's message, or the thrown value as text. */
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The sheet grid for the current settings, or `null` with the reason it is invalid. */
type GridResult = {
  /** The grid, or `null` when there is no sheet or the settings are invalid. */
  grid: SheetGrid | null;
  /** Why the settings are invalid; left out when they are valid or there is no sheet. */
  error?: string;
};
/** The frames in the selected cell range, or `null` with the reason it is invalid. */
type SliceResult = {
  /** The selected frames, or `null` when there is no grid or the range is invalid. */
  selection: SheetSelection | null;
  /** Why the range is invalid; left out when it is valid or there is no grid. */
  error?: string;
};

/** Lets the user load a PNG spritesheet or sample, pick a range of cells and import it. */
export default function SpritesheetImport({ onImport, onClose }: Props): React.JSX.Element {
  const [settings, setSettings] = useState(INITIAL_GRID);
  const range = useSheetRange();
  const [delay, setDelay] = useState(String(DEFAULT_FRAME_DELAY_MS));
  const [loop, setLoop] = useState('forever');
  const [playCount, setPlayCount] = useState('2');
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fileError, setFileError] = useState('');
  const [sampleId, setSampleId] = useState('');
  const [source, setSource] = useState<{ image: ImageData; name: string } | null>(null);
  const request = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileId = useId();
  const sampleFieldId = useId();
  const loopId = useId();
  const sample = SPRITESHEET_SAMPLES.find(({ id }) => id === sampleId);

  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );

  async function loadSource(
    name: string,
    decode: () => Promise<ImageData>,
    preset?: SpritesheetSample,
  ): Promise<void> {
    const current = ++request.current;
    setSampleId(preset?.id ?? '');
    setSource(null);
    setFileError('');
    setLoading(true);
    range.reset();
    setConfirmed(false);
    try {
      const image = await decode();
      if (current !== request.current) return;
      if (preset) {
        setSettings({
          ...INITIAL_GRID,
          width: String(preset.width),
          height: String(preset.height),
          marginX: String(preset.margin ?? 0),
          marginY: String(preset.margin ?? 0),
          gapX: String(preset.gapX ?? 0),
        });
        range.reset(preset.first, preset.last);
        setDelay(String(preset.delayMs ?? DEFAULT_FRAME_DELAY_MS));
        setLoop(preset.playsOnce ? 'once' : 'forever');
      }
      setSource({ image, name });
    } catch (error) {
      if (current === request.current) {
        setSampleId('');
        if (fileInput.current) fileInput.current.value = '';
        setFileError(errorText(error));
      }
    } finally {
      if (current === request.current) setLoading(false);
    }
  }

  function loadFile(file: File): void {
    if (sample) {
      setSettings(INITIAL_GRID);
      setDelay(String(DEFAULT_FRAME_DELAY_MS));
      setLoop('forever');
    }
    const stem = Array.from(file.name.replace(/\.png$/i, ''), (character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 ? ' ' : character;
    }).join('');
    const name = normalizeName(stem).slice(0, MAX_NAME_LENGTH).trim() || 'Imported spritesheet';
    void loadSource(name, () => decodeSpritesheet(file));
  }

  function loadSample(id: string): void {
    const preset = SPRITESHEET_SAMPLES.find((entry) => entry.id === id);
    if (!preset) return;
    if (fileInput.current) fileInput.current.value = '';
    void loadSource(
      preset.name,
      async () => {
        const response = await fetch(preset.url);
        if (!response.ok)
          throw new Error(`Could not load "${preset.name}". Try selecting it again.`);
        return decodeSpritesheet(await response.blob());
      },
      preset,
    );
  }

  const dimensions = useMemo(
    (): SheetGridSettings => ({
      width: wholeNumber(settings.width),
      height: wholeNumber(settings.height),
      marginX: wholeNumber(settings.marginX),
      marginY: wholeNumber(settings.marginY),
      gapX: wholeNumber(settings.gapX),
      gapY: wholeNumber(settings.gapY),
    }),
    [settings],
  );
  const { grid, error: gridError } = useMemo((): GridResult => {
    if (!source) return { grid: null };
    try {
      return { grid: makeSheetGrid(source.image.width, source.image.height, dimensions) };
    } catch (error) {
      return { grid: null, error: errorText(error) };
    }
  }, [source, dimensions]);
  const firstCell = wholeNumber(range.first);
  const lastCell = wholeNumber(range.last);
  const { selection, error: sliceError } = useMemo((): SliceResult => {
    if (!source || !grid) return { selection: null };
    try {
      return { selection: sliceSheet(source.image, grid, firstCell, lastCell) };
    } catch (error) {
      return { selection: null, error: errorText(error) };
    }
  }, [source, grid, firstCell, lastCell]);
  const count = selection?.frames.length ?? 0;
  const delayMs = wholeNumber(delay);
  const plays = loop === 'forever' ? 0 : loop === 'once' ? 1 : wholeNumber(playCount);
  const validPlays =
    Number.isInteger(plays) && plays >= (loop === 'count' ? 2 : 0) && plays <= MAX_PLAYS;
  const bitmap = useMemo(
    () => (source && canEditSheet(source.image) ? readSheetBitmap(source.image) : null),
    [source],
  );
  const validTiming = isFrameDelay(delayMs) && validPlays;
  const canImport = selection && validTiming && (!selection.hasPartialAlpha || confirmed);
  const canOpenSheet = selection && validTiming && bitmap && (!bitmap.hasPartialAlpha || confirmed);

  function importSelection(editSheet: boolean): void {
    if (!source || !grid || !selection || !(editSheet ? canOpenSheet : canImport)) return;
    try {
      const sheet =
        editSheet && bitmap
          ? {
              grid: dimensions,
              animations: [
                { name: 'Animation 1', first: firstCell, last: lastCell, delayMs, plays },
              ],
            }
          : undefined;
      if (
        onImport({
          format: PIXEL_DOCUMENT_FORMAT,
          version: PIXEL_DOCUMENT_VERSION,
          name: source.name,
          width: sheet ? source.image.width : grid.width,
          height: sheet ? source.image.height : grid.height,
          frames:
            sheet && bitmap
              ? [bitmap.frame]
              : selection.frames.map((frame) => ({ ...frame, delayMs })),
          plays: sheet ? 0 : plays,
          ...(sheet ? { sheet } : {}),
        })
      )
        onClose();
    } catch (error) {
      setFileError(errorText(error));
    }
  }

  function gridField(key: keyof typeof INITIAL_GRID, label: string): React.JSX.Element {
    const dimension = key === 'width' || key === 'height';
    return (
      <NumberField
        label={label}
        value={settings[key]}
        min={dimension ? 1 : 0}
        max={dimension ? 128 : 4096}
        onChange={(value) => {
          setSettings((previous) => ({ ...previous, [key]: value }));
          range.reset();
          setConfirmed(false);
        }}
      />
    );
  }

  return (
    <form
      className="pixel-stack sheet-import"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        importSelection(false);
      }}
    >
      {source && (
        <div className="sheet-stage">
          <div className="sheet-viewport">
            <SpritesheetPreview
              image={source.image}
              grid={grid}
              first={firstCell}
              count={count}
              onSelectCell={(cell) => {
                range.pick(cell);
                setConfirmed(false);
              }}
            />
          </div>
          {grid && (
            <div className="sheet-instructions" aria-live="polite">
              <p className="pixel-hint" aria-hidden={range.anchor !== null}>
                Select the first and last frames on the sheet, or enter their cell numbers.
              </p>
              <p className="pixel-hint" aria-hidden={range.anchor === null}>
                Cell {range.anchor} selected. Select the other end of the range.
              </p>
            </div>
          )}
        </div>
      )}
      <div className="pixel-stack sheet-controls">
        <FieldGroup label="PNG spritesheet" htmlFor={fileId}>
          <Input
            ref={fileInput}
            id={fileId}
            autoFocus
            type="file"
            accept=".png,image/png"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) loadFile(file);
            }}
          />
        </FieldGroup>
        <FieldGroup label="Or try a sample" htmlFor={sampleFieldId}>
          <Select
            id={sampleFieldId}
            value={sampleId}
            onChange={(event) => loadSample(event.target.value)}
          >
            <option value="" disabled>
              Choose a spritesheet
            </option>
            {SPRITESHEET_SAMPLES.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </FieldGroup>
        {loading && <p role="status">Reading PNG…</p>}
        {fileError && (
          <Alert tone="danger" role="alert">
            {fileError}
          </Alert>
        )}
        {source && (
          <>
            <p className="pixel-hint">
              {source.image.width} × {source.image.height} px
            </p>
            {sample && (
              <p className="pixel-hint">
                <AssetAttribution {...sample.credit} />
              </p>
            )}
            <div className="pixel-fields">
              {gridField('width', 'Frame width (px)')}
              {gridField('height', 'Frame height (px)')}
            </div>
            <details key={sampleId} open={sample?.margin ? true : undefined}>
              <summary>Margins and spacing</summary>
              <div className="pixel-fields">
                {gridField('marginX', 'Left and right margin (px)')}
                {gridField('marginY', 'Top and bottom margin (px)')}
                {gridField('gapX', 'Horizontal spacing (px)')}
                {gridField('gapY', 'Vertical spacing (px)')}
              </div>
            </details>
            {gridError && (
              <Alert tone="danger" role="alert">
                {gridError}
              </Alert>
            )}
            {grid && (
              <>
                <p className="pixel-hint">
                  {grid.columns} columns × {grid.rows} rows. Cells are numbered left to right, then
                  top to bottom.
                </p>
                {(grid.unusedX > 0 || grid.unusedY > 0) && (
                  <Alert tone="warning">Incomplete edge cells are excluded from the grid.</Alert>
                )}
                <div className="pixel-fields">
                  <NumberField
                    label="First cell"
                    min={1}
                    max={grid.columns * grid.rows}
                    value={range.first}
                    onChange={(value) => {
                      range.setFirst(value);
                      setConfirmed(false);
                    }}
                  />
                  <NumberField
                    label="Last cell"
                    min={1}
                    max={grid.columns * grid.rows}
                    value={range.last}
                    onChange={(value) => {
                      range.setLast(value);
                      setConfirmed(false);
                    }}
                  />
                </div>
                {sliceError && (
                  <Alert tone="danger" role="alert">
                    {sliceError}
                  </Alert>
                )}
                {!!count && (
                  <p role="status">
                    {count} {count === 1 ? 'frame' : 'frames'} selected
                  </p>
                )}
                <div className="pixel-fields">
                  <NumberField
                    label="Frame delay (ms)"
                    min={0}
                    max={MAX_FRAME_DELAY_MS}
                    value={delay}
                    onChange={setDelay}
                  />
                  <FieldGroup label="Plays" htmlFor={loopId}>
                    <Select
                      id={loopId}
                      value={loop}
                      onChange={(event) => setLoop(event.target.value)}
                    >
                      <option value="forever">Forever</option>
                      <option value="once">Once</option>
                      <option value="count">Set count</option>
                    </Select>
                  </FieldGroup>
                  {loop === 'count' && (
                    <NumberField
                      label="Play count"
                      min={2}
                      max={MAX_PLAYS}
                      value={playCount}
                      onChange={setPlayCount}
                    />
                  )}
                </div>
                {!isFrameDelay(delayMs) && (
                  <Alert tone="danger" role="alert">
                    Enter a frame delay of 0–655,350 ms.
                  </Alert>
                )}
                {!validPlays && (
                  <Alert tone="danger" role="alert">
                    Enter a play count of 2–65,536.
                  </Alert>
                )}
                {(selection?.hasPartialAlpha || bitmap?.hasPartialAlpha) && (
                  <Alert tone="warning">
                    <label>
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(event) => setConfirmed(event.target.checked)}
                      />{' '}
                      Convert partially transparent pixels: below 50% opacity becomes transparent;
                      50% or above becomes opaque. Editing the sheet applies this to the entire PNG.
                    </label>
                  </Alert>
                )}
                {!bitmap && (
                  <p className="pixel-hint">
                    Edit sheet supports PNGs up to {MAX_EDITABLE_SHEET_SIDE} px per side. You can
                    still import the selected frames.
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>
      <div className="pixel-actions pixel-actions-end">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        {bitmap && (
          <Button
            type="button"
            variant="secondary"
            disabled={!canOpenSheet}
            onClick={() => importSelection(true)}
          >
            Edit sheet
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={!canImport}>
          Import frames
        </Button>
      </div>
    </form>
  );
}
