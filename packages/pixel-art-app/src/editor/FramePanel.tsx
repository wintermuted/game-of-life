import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  FieldGroup,
  Input,
  Select,
  Tooltip,
} from '@wintermuted/ui-react';
import { ArrowLeft, ArrowRight, Copy, Layers, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { MAX_FRAME_DELAY_MS, frameImage, isFrameDelay, maxFramesFor } from '../domain';
import PixelThumbnail from './PixelThumbnail';
import { playOptionsFor } from './playOptions';
import { PixelEditor } from './usePixelEditor';
import { Playback } from './usePlayback';

/** Props for {@link FramePanel}. */
interface Props {
  /** The editor holding the artwork whose frames the panel lists and edits. */
  editor: PixelEditor;
  /** The animation preview, which any frame edit stops. */
  playback: Playback;
}

/** A frame action shown as an icon button in the panel header. */
interface IconAction {
  /** A stable id for the button, used as its React key. */
  id: string;
  /** The accessible name of the button. */
  label: string;
  /** The text shown when the user hovers or focuses the button. */
  tooltip: string;
  /** The icon shown on the button. */
  icon: React.ReactNode;
  /** Whether the button is disabled. Defaults to `false`. */
  disabled?: boolean;
  /** Called when the user activates the button. */
  onClick: () => void;
}

/** Shows an icon-only ghost button with a tooltip. */
function IconButton({
  label,
  tooltip,
  icon,
  disabled,
  onClick,
}: Omit<IconAction, 'id'>): React.JSX.Element {
  return (
    <Tooltip text={tooltip}>
      <Button
        size="sm"
        variant="ghost"
        icon={icon}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      />
    </Tooltip>
  );
}

/**
 * Shows the artwork's frames as thumbnails and lets the user select, add, duplicate, reorder and
 * delete frames, preview the animation, toggle onion skin, and set the frame delay and play count.
 */
export default function FramePanel({ editor, playback }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const { document, frameIndex } = editor;
  const count = document.frames.length;
  const animated = count > 1;
  const delayMs = document.frames[frameIndex].delayMs;
  const [delay, setDelay] = useState(String(delayMs));
  const [delayInvalid, setDelayInvalid] = useState(false);

  useEffect(() => {
    setDelay(String(delayMs));
    setDelayInvalid(false);
  }, [frameIndex, delayMs]);

  const commitDelay = () => {
    const value = Number(delay);
    if (delay.trim() !== '' && isFrameDelay(value)) {
      editor.setFrameDelay(value);
      setDelayInvalid(false);
    } else setDelayInvalid(true);
  };

  // Frame edits stop playback so the canvas shows the frame being changed.
  const act = (edit: () => void) => () => {
    playback.stop();
    edit();
  };
  const shown = playback.playing ? playback.frame : frameIndex;
  const actions: IconAction[] = [
    {
      id: 'add',
      label: t('frames.add'),
      tooltip: t('frames.addTitle', { max: maxFramesFor(document) }),
      icon: <Plus size={14} />,
      disabled: !editor.canAddFrame,
      onClick: act(editor.addFrame),
    },
    {
      id: 'duplicate',
      label: t('frames.duplicate'),
      tooltip: t('frames.duplicateTitle'),
      icon: <Copy size={14} />,
      disabled: !editor.canAddFrame,
      onClick: act(editor.duplicateFrame),
    },
  ];
  if (animated)
    actions.push(
      {
        id: 'earlier',
        label: t('frames.earlier'),
        tooltip: t('frames.earlier'),
        icon: <ArrowLeft size={14} className="mirror-in-rtl" />,
        disabled: frameIndex === 0,
        onClick: act(() => editor.moveFrame(-1)),
      },
      {
        id: 'later',
        label: t('frames.later'),
        tooltip: t('frames.later'),
        icon: <ArrowRight size={14} className="mirror-in-rtl" />,
        disabled: frameIndex === count - 1,
        onClick: act(() => editor.moveFrame(1)),
      },
      {
        id: 'delete',
        label: t('frames.delete'),
        tooltip: t('frames.deleteTitle'),
        icon: <Trash2 size={14} />,
        onClick: act(editor.deleteFrame),
      },
    );

  return (
    <Card aria-labelledby="frames-heading">
      <CardHeader>
        <CardTitle id="frames-heading">
          {t('frames.title')} <Badge tone="neutral">{count}</Badge>
        </CardTitle>
        <div className="pixel-actions" role="group" aria-label={t('frames.actions')}>
          {actions.map(({ id, ...action }) => (
            <IconButton key={id} {...action} />
          ))}
        </div>
      </CardHeader>
      <CardBody className="pixel-stack">
        <ol className="pixel-frame-strip" aria-label={t('frames.title')}>
          {document.frames.map((frame, index) => (
            <li key={index}>
              <Button
                size="sm"
                variant={index === shown ? 'primary' : 'ghost'}
                className="pixel-frame"
                aria-pressed={index === frameIndex}
                aria-label={t('frames.frame', { number: index + 1, delay: frame.delayMs })}
                onClick={act(() => editor.selectFrame(index))}
              >
                <PixelThumbnail image={frameImage(document, index)} size={32} />
                <span className="pixel-hint">{index + 1}</span>
              </Button>
            </li>
          ))}
        </ol>
        {animated ? (
          <div className="pixel-actions">
            <Button
              size="sm"
              variant={playback.playing ? 'primary' : 'secondary'}
              icon={playback.playing ? <Pause size={14} /> : <Play size={14} />}
              aria-pressed={playback.playing}
              onClick={playback.toggle}
            >
              {playback.playing ? t('common.pause') : t('common.play')}
            </Button>
            <Tooltip text={t('frames.onionTitle')}>
              <Button
                size="sm"
                variant={editor.onionSkin ? 'primary' : 'ghost'}
                icon={<Layers size={14} />}
                aria-pressed={editor.onionSkin}
                onClick={() => editor.setOnionSkin(!editor.onionSkin)}
              >
                {t('frames.onion')}
              </Button>
            </Tooltip>
            <FieldGroup
              label={t('common.frameDelay')}
              htmlFor="frame-delay"
              error={
                delayInvalid ? t('frames.delayInvalid', { max: MAX_FRAME_DELAY_MS }) : undefined
              }
            >
              <Input
                id="frame-delay"
                className="pixel-delay-input"
                type="number"
                min={0}
                max={MAX_FRAME_DELAY_MS}
                step={10}
                value={delay}
                onChange={(event) => setDelay(event.target.value)}
                onBlur={commitDelay}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitDelay();
                }}
              />
            </FieldGroup>
            <FieldGroup label={t('common.plays')} htmlFor="frame-plays">
              <Select
                id="frame-plays"
                value={String(document.plays)}
                onChange={(event) => editor.setPlays(Number(event.target.value))}
              >
                {playOptionsFor(t, document.plays).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FieldGroup>
            {playback.playing && (
              <span className="pixel-hint" role="status" data-testid="playback-status">
                {t('frames.previewing', { frame: playback.frame + 1, count })}
              </span>
            )}
          </div>
        ) : (
          <p className="pixel-hint">{t('frames.hint')}</p>
        )}
      </CardBody>
    </Card>
  );
}
