import { useEffect, useState } from 'react';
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
  /** The accessible name of the button, also used as its React key. */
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
function IconButton({ label, tooltip, icon, disabled, onClick }: IconAction): React.JSX.Element {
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
  const { document, frameIndex } = editor;
  const count = document.frames.length;
  const animated = count > 1;
  const delayMs = document.frames[frameIndex].delayMs;
  const [delay, setDelay] = useState(String(delayMs));
  const [delayError, setDelayError] = useState<string | undefined>();

  useEffect(() => {
    setDelay(String(delayMs));
    setDelayError(undefined);
  }, [frameIndex, delayMs]);

  const commitDelay = () => {
    const value = Number(delay);
    if (delay.trim() !== '' && isFrameDelay(value)) {
      editor.setFrameDelay(value);
      setDelayError(undefined);
    } else setDelayError(`Use a whole number from 0 to ${MAX_FRAME_DELAY_MS}.`);
  };

  // Frame edits stop playback so the canvas shows the frame being changed.
  const act = (edit: () => void) => () => {
    playback.stop();
    edit();
  };
  const shown = playback.playing ? playback.frame : frameIndex;
  const actions: IconAction[] = [
    {
      label: 'Add frame',
      tooltip: `Add a blank frame (up to ${maxFramesFor(document)} at this size)`,
      icon: <Plus size={14} />,
      disabled: !editor.canAddFrame,
      onClick: act(editor.addFrame),
    },
    {
      label: 'Duplicate frame',
      tooltip: 'Duplicate this frame',
      icon: <Copy size={14} />,
      disabled: !editor.canAddFrame,
      onClick: act(editor.duplicateFrame),
    },
  ];
  if (animated)
    actions.push(
      {
        label: 'Move frame earlier',
        tooltip: 'Move frame earlier',
        icon: <ArrowLeft size={14} />,
        disabled: frameIndex === 0,
        onClick: act(() => editor.moveFrame(-1)),
      },
      {
        label: 'Move frame later',
        tooltip: 'Move frame later',
        icon: <ArrowRight size={14} />,
        disabled: frameIndex === count - 1,
        onClick: act(() => editor.moveFrame(1)),
      },
      {
        label: 'Delete frame',
        tooltip: 'Delete this frame',
        icon: <Trash2 size={14} />,
        onClick: act(editor.deleteFrame),
      },
    );

  return (
    <Card aria-labelledby="frames-heading">
      <CardHeader>
        <CardTitle id="frames-heading">
          Frames <Badge tone="neutral">{count}</Badge>
        </CardTitle>
        <div className="pixel-actions" role="group" aria-label="Frame actions">
          {actions.map((action) => (
            <IconButton key={action.label} {...action} />
          ))}
        </div>
      </CardHeader>
      <CardBody className="pixel-stack">
        <ol className="pixel-frame-strip" aria-label="Frames">
          {document.frames.map((frame, index) => (
            <li key={index}>
              <Button
                size="sm"
                variant={index === shown ? 'primary' : 'ghost'}
                className="pixel-frame"
                aria-pressed={index === frameIndex}
                aria-label={`Frame ${index + 1}, ${frame.delayMs} ms`}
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
              {playback.playing ? 'Pause' : 'Play'}
            </Button>
            <Tooltip text="Show the previous frame faintly while drawing">
              <Button
                size="sm"
                variant={editor.onionSkin ? 'primary' : 'ghost'}
                icon={<Layers size={14} />}
                aria-pressed={editor.onionSkin}
                onClick={() => editor.setOnionSkin(!editor.onionSkin)}
              >
                Onion skin
              </Button>
            </Tooltip>
            <FieldGroup label="Frame delay (ms)" htmlFor="frame-delay" error={delayError}>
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
            <FieldGroup label="Plays" htmlFor="frame-plays">
              <Select
                id="frame-plays"
                value={String(document.plays)}
                onChange={(event) => editor.setPlays(Number(event.target.value))}
              >
                {playOptionsFor(document.plays).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FieldGroup>
            {playback.playing && (
              <span className="pixel-hint" role="status" data-testid="playback-status">
                Previewing frame {playback.frame + 1} of {count}
              </span>
            )}
          </div>
        ) : (
          <p className="pixel-hint">Add or duplicate a frame to start an animation.</p>
        )}
      </CardBody>
    </Card>
  );
}
