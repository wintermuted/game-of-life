import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { errorText } from '../i18n/errorText';
import { Message, MessageError, causeMessage, messageText } from '../i18n/message';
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
  const { t } = useTranslation();
  const [settings, setSettings] = useState(INITIAL_GRID);
  const range = useSheetRange();
  const [delay, setDelay] = useState(String(DEFAULT_FRAME_DELAY_MS));
  const [loop, setLoop] = useState('forever');
  const [playCount, setPlayCount] = useState('2');
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fileError, setFileError] = useState<Message | null>(null);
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
    setFileError(null);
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
        setFileError(causeMessage(error));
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
    const name = normalizeName(stem).slice(0, MAX_NAME_LENGTH).trim() || t('import.defaultName');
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
          throw new MessageError({ key: 'import.sampleLoadFailed', values: { name: preset.name } });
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
      return { grid: null, error: errorText(t, error) };
    }
  }, [t, source, dimensions]);
  const firstCell = wholeNumber(range.first);
  const lastCell = wholeNumber(range.last);
  const { selection, error: sliceError } = useMemo((): SliceResult => {
    if (!source || !grid) return { selection: null };
    try {
      return { selection: sliceSheet(source.image, grid, firstCell, lastCell) };
    } catch (error) {
      return { selection: null, error: errorText(t, error) };
    }
  }, [t, source, grid, firstCell, lastCell]);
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
                {
                  name: t('sheet.defaultName'),
                  first: firstCell,
                  last: lastCell,
                  delayMs,
                  plays,
                },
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
      setFileError(causeMessage(error));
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
                {t('import.selectRange')}
              </p>
              <p className="pixel-hint" aria-hidden={range.anchor === null}>
                {t('import.anchor', { cell: range.anchor ?? 0 })}
              </p>
            </div>
          )}
        </div>
      )}
      <div className="pixel-stack sheet-controls">
        <FieldGroup label={t('import.file')} htmlFor={fileId}>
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
        <FieldGroup label={t('import.sample')} htmlFor={sampleFieldId}>
          <Select
            id={sampleFieldId}
            value={sampleId}
            onChange={(event) => loadSample(event.target.value)}
          >
            <option value="" disabled>
              {t('import.chooseSample')}
            </option>
            {SPRITESHEET_SAMPLES.map(({ id, name }) => (
              <option key={id} value={id} translate="no">
                {name}
              </option>
            ))}
          </Select>
        </FieldGroup>
        {loading && <p role="status">{t('import.reading')}</p>}
        {fileError && (
          <Alert tone="danger" role="alert">
            {messageText(t, fileError)}
          </Alert>
        )}
        {source && (
          <>
            <p className="pixel-hint">
              {t('common.size', { width: source.image.width, height: source.image.height })}
            </p>
            {sample && (
              <p className="pixel-hint">
                <AssetAttribution {...sample.credit} />
              </p>
            )}
            <div className="pixel-fields">
              {gridField('width', t('import.frameWidth'))}
              {gridField('height', t('import.frameHeight'))}
            </div>
            <details key={sampleId} open={sample?.margin ? true : undefined}>
              <summary>{t('import.margins')}</summary>
              <div className="pixel-fields">
                {gridField('marginX', t('import.marginX'))}
                {gridField('marginY', t('import.marginY'))}
                {gridField('gapX', t('import.gapX'))}
                {gridField('gapY', t('import.gapY'))}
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
                  {t('import.grid', { columns: grid.columns, rows: grid.rows })}
                </p>
                {(grid.unusedX > 0 || grid.unusedY > 0) && (
                  <Alert tone="warning">{t('import.unusedEdges')}</Alert>
                )}
                <div className="pixel-fields">
                  <NumberField
                    label={t('common.firstCell')}
                    min={1}
                    max={grid.columns * grid.rows}
                    value={range.first}
                    onChange={(value) => {
                      range.setFirst(value);
                      setConfirmed(false);
                    }}
                  />
                  <NumberField
                    label={t('common.lastCell')}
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
                {!!count && <p role="status">{t('import.selected', { count })}</p>}
                <div className="pixel-fields">
                  <NumberField
                    label={t('common.frameDelay')}
                    min={0}
                    max={MAX_FRAME_DELAY_MS}
                    value={delay}
                    onChange={setDelay}
                  />
                  <FieldGroup label={t('common.plays')} htmlFor={loopId}>
                    <Select
                      id={loopId}
                      value={loop}
                      onChange={(event) => setLoop(event.target.value)}
                    >
                      <option value="forever">{t('import.loop.forever')}</option>
                      <option value="once">{t('import.loop.once')}</option>
                      <option value="count">{t('import.loop.count')}</option>
                    </Select>
                  </FieldGroup>
                  {loop === 'count' && (
                    <NumberField
                      label={t('import.playCount')}
                      min={2}
                      max={MAX_PLAYS}
                      value={playCount}
                      onChange={setPlayCount}
                    />
                  )}
                </div>
                {!isFrameDelay(delayMs) && (
                  <Alert tone="danger" role="alert">
                    {t('import.delayInvalid', { max: MAX_FRAME_DELAY_MS })}
                  </Alert>
                )}
                {!validPlays && (
                  <Alert tone="danger" role="alert">
                    {t('import.playsInvalid', { max: MAX_PLAYS })}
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
                      {t('import.convertAlpha')}
                    </label>
                  </Alert>
                )}
                {!bitmap && (
                  <p className="pixel-hint">
                    {t('import.editLimit', { max: MAX_EDITABLE_SHEET_SIDE })}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>
      <div className="pixel-actions pixel-actions-end">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        {bitmap && (
          <Button
            type="button"
            variant="secondary"
            disabled={!canOpenSheet}
            onClick={() => importSelection(true)}
          >
            {t('import.editSheet')}
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={!canImport}>
          {t('import.importFrames')}
        </Button>
      </div>
    </form>
  );
}
