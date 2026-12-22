import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  FieldGroup,
  Input,
  Select,
} from '@wintermuted/ui-react';
import {
  DEFAULT_FRAME_DELAY_MS,
  MAX_FRAME_DELAY_MS,
  MAX_NAME_LENGTH,
  MAX_PLAYS,
  PixelFrame,
  maxFramesFor,
  normalizeName,
} from '../domain';
import {
  MAX_SHEET_ANIMATIONS,
  SheetAnimation,
  SheetMetadata,
  makeSheetGrid,
  readSheetAnimation,
  sheetAnimationFrames,
  sheetCellAt,
} from '../domain/spritesheet';
import { Message, causeMessage, messageText } from '../i18n/message';
import CanvasViewport from './CanvasViewport';
import { PixelDrag } from './PixelCanvas';
import PixelThumbnail from './PixelThumbnail';
import { SheetNumberField } from './SheetFields';
import SheetGridOverlay from './SheetGridOverlay';
import { PixelEditor } from './usePixelEditor';
import usePlayback from './usePlayback';
import { useSheetRange, wholeNumber } from './useSheetRange';
import { ViewSettings } from './view';

/** Props for {@link SheetWorkspace}. */
interface Props {
  /** The editor holding the spritesheet document. */
  editor: PixelEditor;
  /** The open document's spritesheet grid and animations. */
  sheet: SheetMetadata;
  /** The editor's display settings; grid lines also toggle the sheet's cell outlines. */
  view: ViewSettings;
  /** Whether the dark theme is active. */
  isDark: boolean;
  /** Whether the workspace is hidden behind another page, which stops animation playback. */
  hidden: boolean;
  /** Called when the user asks to export a sheet animation as a GIF, with that animation. */
  onExport: (animation: SheetAnimation) => void;
}

const NO_FRAMES: readonly PixelFrame[] = [];

/**
 * Shows a spritesheet on the canvas with its cell grid, and lets the user preview, add, edit,
 * remove and export its animations, picking each animation's range of cells on the canvas.
 */
export default function SheetWorkspace({
  editor,
  sheet,
  view,
  isDark,
  hidden,
  onExport,
}: Props): React.JSX.Element {
  const { t } = useTranslation();
  const {
    width,
    height,
    frames: [bitmap],
  } = editor.document;
  const { animations } = sheet;
  const grid = useMemo(() => makeSheetGrid(width, height, sheet.grid), [width, height, sheet.grid]);
  const [selected, setSelected] = useState(0);
  const active = Math.min(selected, animations.length - 1);
  const clip = animations[active];
  const frames = useMemo(
    () =>
      clip ? sheetAnimationFrames({ width, height, pixels: bitmap.pixels }, grid, clip) : NO_FRAMES,
    [width, height, bitmap.pixels, grid, clip],
  );
  const playback = usePlayback(frames, 0);
  const { stop } = playback;
  useEffect(() => {
    if (hidden) stop();
  }, [hidden, stop]);
  const [draft, setDraft] = useState<{ kind: 'new' | 'existing'; base: SheetMetadata } | null>(
    null,
  );
  const editing = draft?.base === sheet ? draft.kind : null;
  const [name, setName] = useState('');
  const [delay, setDelay] = useState('');
  const [plays, setPlays] = useState('');
  const [error, setError] = useState<Message | null>(null);
  const range = useSheetRange();
  const [dragged, setDragged] = useState<{ first: number; last: number } | null>(null);
  const nameId = useId();
  const clipId = useId();
  const total = grid.columns * grid.rows;
  const first = editing ? (dragged?.first ?? wholeNumber(range.first)) : (clip?.first ?? 1);
  const last = editing ? (dragged?.last ?? wholeNumber(range.last)) : (clip?.last ?? 0);
  const count =
    first >= 1 && last <= total && last >= first && last - first < maxFramesFor(grid)
      ? last - first + 1
      : 0;

  function edit(target?: SheetAnimation): void {
    stop();
    setError(null);
    setName(target?.name ?? '');
    setDelay(String(target?.delayMs ?? DEFAULT_FRAME_DELAY_MS));
    setPlays(String(target?.plays ?? 0));
    range.reset(target?.first, target?.last);
    setDragged(null);
    setDraft({ kind: target ? 'existing' : 'new', base: sheet });
  }

  const dragPixels: PixelDrag = (start, end, phase) => {
    if (phase === 'cancel') {
      setDragged(null);
      return;
    }
    const from = sheetCellAt(grid, start.x, start.y);
    const to = end && sheetCellAt(grid, end.x, end.y);
    let next = dragged;
    if (from !== null && to !== null) {
      const baseFirst = wholeNumber(range.first);
      const baseLast = wholeNumber(range.last);
      if (
        editing === 'existing' &&
        range.anchor === null &&
        baseFirst >= 1 &&
        baseLast <= total &&
        from >= baseFirst &&
        from <= baseLast
      ) {
        const offset = Math.max(1 - baseFirst, Math.min(total - baseLast, to - from));
        next = { first: baseFirst + offset, last: baseLast + offset };
      } else {
        next = { first: Math.min(from, to), last: Math.max(from, to) };
      }
    }
    if (phase === 'end') {
      if (next) range.reset(next.first, next.last);
      setDragged(null);
    } else if (next !== dragged) {
      setDragged(next);
    }
  };

  function saveClip(): void {
    try {
      const animation = readSheetAnimation(
        {
          name: normalizeName(name),
          first,
          last,
          delayMs: wholeNumber(delay),
          plays: wholeNumber(plays),
        },
        grid,
      );
      const index = editing === 'new' ? animations.length : active;
      const next =
        index === animations.length
          ? [...animations, animation]
          : animations.map((item, at) => (at === index ? animation : item));
      editor.setSheetAnimations(next);
      setSelected(index);
      setDraft(null);
      setError(null);
    } catch (cause) {
      setError(causeMessage(cause));
    }
  }

  function removeClip(): void {
    try {
      editor.setSheetAnimations(animations.filter((_, index) => index !== active));
      setSelected(Math.max(0, Math.min(active, animations.length - 2)));
      stop();
      setError(null);
    } catch (cause) {
      setError(causeMessage(cause));
    }
  }

  return (
    <>
      <CanvasViewport
        editor={editor}
        isDark={isDark}
        view={view}
        overlay={
          <SheetGridOverlay
            width={width}
            height={height}
            grid={grid}
            first={first}
            count={count}
            showGrid={view.gridLines}
          />
        }
        onPickPixel={
          editing
            ? ({ x, y }) => {
                const cell = sheetCellAt(grid, x, y);
                if (cell !== null) range.pick(cell);
              }
            : undefined
        }
        onDragPixels={editing ? dragPixels : undefined}
      />
      <Card aria-labelledby="sheet-animations-heading">
        <CardHeader>
          <CardTitle id="sheet-animations-heading">{t('sheet.title')}</CardTitle>
          {!editing && (
            <Button
              size="sm"
              variant="secondary"
              disabled={animations.length >= MAX_SHEET_ANIMATIONS}
              onClick={() => edit()}
            >
              {t('sheet.add')}
            </Button>
          )}
        </CardHeader>
        <CardBody className="pixel-stack">
          {error && (
            <Alert role="alert" tone="danger">
              {messageText(t, error)}
            </Alert>
          )}
          {editing ? (
            <form
              className="pixel-stack"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                saveClip();
              }}
            >
              <p className="pixel-hint" aria-live="polite">
                {range.anchor === null
                  ? editing === 'existing'
                    ? t('sheet.hintMove')
                    : t('sheet.hintNew')
                  : t('sheet.hintAnchor', { cell: range.anchor })}
              </p>
              <FieldGroup label={t('sheet.animationName')} htmlFor={nameId}>
                <Input
                  id={nameId}
                  value={name}
                  maxLength={MAX_NAME_LENGTH}
                  onChange={(event) => setName(event.target.value)}
                />
              </FieldGroup>
              <div className="pixel-fields">
                <SheetNumberField
                  label={t('common.firstCell')}
                  min={1}
                  max={total}
                  value={dragged ? String(first) : range.first}
                  onChange={range.setFirst}
                />
                <SheetNumberField
                  label={t('common.lastCell')}
                  min={1}
                  max={total}
                  value={dragged ? String(last) : range.last}
                  onChange={range.setLast}
                />
                <SheetNumberField
                  label={t('common.frameDelay')}
                  min={0}
                  max={MAX_FRAME_DELAY_MS}
                  value={delay}
                  onChange={setDelay}
                />
                <SheetNumberField
                  label={t('sheet.playsLabel')}
                  min={0}
                  max={MAX_PLAYS}
                  value={plays}
                  onChange={setPlays}
                />
              </div>
              <div className="pixel-actions">
                <Button type="submit" size="sm" variant="primary">
                  {t('sheet.save')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDraft(null);
                    setError(null);
                  }}
                >
                  {t('common.cancel')}
                </Button>
              </div>
            </form>
          ) : clip ? (
            <>
              <div className="sheet-animation-preview">
                <div
                  className="sheet-animation-thumbnail"
                  role="img"
                  aria-label={t('sheet.previewLabel', { name: clip.name })}
                >
                  <PixelThumbnail
                    size={64}
                    image={{
                      width: grid.width,
                      height: grid.height,
                      pixels: frames[playback.frame]?.pixels ?? frames[0].pixels,
                    }}
                  />
                </div>
                <div className="pixel-stack">
                  <FieldGroup label={t('sheet.animation')} htmlFor={clipId}>
                    <Select
                      id={clipId}
                      value={String(active)}
                      onChange={(event) => {
                        stop();
                        setError(null);
                        setSelected(Number(event.target.value));
                      }}
                    >
                      {animations.map((animation, index) => (
                        <option key={animation.name} value={index} translate="no">
                          {animation.name}
                        </option>
                      ))}
                    </Select>
                  </FieldGroup>
                  <p className="pixel-hint">
                    {t('sheet.summary', {
                      first: clip.first,
                      last: clip.last,
                      count: frames.length,
                      delay: clip.delayMs,
                    })}
                  </p>
                </div>
              </div>
              <div className="pixel-actions">
                <Button
                  size="sm"
                  variant={playback.playing ? 'primary' : 'secondary'}
                  disabled={frames.length < 2}
                  aria-pressed={playback.playing}
                  onClick={playback.toggle}
                >
                  {playback.playing ? t('common.pause') : t('common.play')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => edit(clip)}>
                  {t('sheet.edit')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onExport(clip)}>
                  {t('common.exportGif')}
                </Button>
                <Button size="sm" variant="ghost" onClick={removeClip}>
                  {t('sheet.remove')}
                </Button>
              </div>
            </>
          ) : (
            <p className="pixel-hint">{t('sheet.empty')}</p>
          )}
        </CardBody>
      </Card>
    </>
  );
}
