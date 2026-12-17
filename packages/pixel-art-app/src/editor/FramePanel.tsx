import { useEffect, useState } from 'react';
import { Badge, Button, Input, Select } from '@wintermuted/ui-react';
import { ArrowLeft, ArrowRight, Copy, Layers, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { MAX_FRAME_DELAY_MS, frameImage, isFrameDelay, maxFramesFor } from '../domain';
import PixelThumbnail from './PixelThumbnail';
import { playOptionsFor } from './playOptions';
import { PixelEditor } from './usePixelEditor';
import { Playback } from './usePlayback';

interface Props {
  editor: PixelEditor;
  playback: Playback;
}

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

  return (
    <section className="pixel-panel pixel-frames" aria-labelledby="frames-heading">
      <div className="pixel-frames-header">
        <h2 id="frames-heading" className="pixel-panel-title">
          Frames <Badge tone="neutral">{count}</Badge>
        </h2>
        <div className="pixel-icon-row" role="group" aria-label="Frame actions">
          <Button
            size="sm"
            variant="ghost"
            icon={<Plus size={14} />}
            aria-label="Add frame"
            title={`Add a blank frame (up to ${maxFramesFor(document)} at this size)`}
            disabled={!editor.canAddFrame}
            onClick={act(editor.addFrame)}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={<Copy size={14} />}
            aria-label="Duplicate frame"
            title="Duplicate this frame"
            disabled={!editor.canAddFrame}
            onClick={act(editor.duplicateFrame)}
          />
          {animated && (
            <>
              <Button
                size="sm"
                variant="ghost"
                icon={<ArrowLeft size={14} />}
                aria-label="Move frame earlier"
                title="Move frame earlier"
                disabled={frameIndex === 0}
                onClick={act(() => editor.moveFrame(-1))}
              />
              <Button
                size="sm"
                variant="ghost"
                icon={<ArrowRight size={14} />}
                aria-label="Move frame later"
                title="Move frame later"
                disabled={frameIndex === count - 1}
                onClick={act(() => editor.moveFrame(1))}
              />
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 size={14} />}
                aria-label="Delete frame"
                title="Delete this frame"
                onClick={act(editor.deleteFrame)}
              />
            </>
          )}
        </div>
      </div>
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
        <div className="pixel-frame-controls">
          <Button
            size="sm"
            variant={playback.playing ? 'primary' : 'secondary'}
            icon={playback.playing ? <Pause size={14} /> : <Play size={14} />}
            aria-pressed={playback.playing}
            onClick={playback.toggle}
          >
            {playback.playing ? 'Pause' : 'Play'}
          </Button>
          <Button
            size="sm"
            variant={editor.onionSkin ? 'primary' : 'ghost'}
            icon={<Layers size={14} />}
            aria-pressed={editor.onionSkin}
            title="Show the previous frame faintly while drawing"
            onClick={() => editor.setOnionSkin(!editor.onionSkin)}
          >
            Onion skin
          </Button>
          <label className="pixel-inline-field" htmlFor="frame-delay">
            Delay
            <Input
              id="frame-delay"
              className="pixel-delay-input"
              type="number"
              min={0}
              max={MAX_FRAME_DELAY_MS}
              step={10}
              value={delay}
              aria-label="Frame delay (ms)"
              aria-invalid={delayError ? true : undefined}
              aria-describedby={delayError ? 'frame-delay-error' : undefined}
              onChange={(event) => setDelay(event.target.value)}
              onBlur={commitDelay}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commitDelay();
              }}
            />
            ms
          </label>
          <label className="pixel-inline-field" htmlFor="frame-plays">
            Plays
            <Select
              id="frame-plays"
              aria-label="Plays"
              value={String(document.plays)}
              onChange={(event) => editor.setPlays(Number(event.target.value))}
            >
              {playOptionsFor(document.plays).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
          {playback.playing && (
            <span className="pixel-hint" role="status" data-testid="playback-status">
              Previewing frame {playback.frame + 1} of {count}
            </span>
          )}
          {delayError && (
            <span id="frame-delay-error" className="wm-field-error">
              {delayError}
            </span>
          )}
        </div>
      ) : (
        <p className="pixel-hint">Add or duplicate a frame to start an animation.</p>
      )}
    </section>
  );
}
