import { useEffect, useState } from 'react';
import { Badge, Button, FieldGroup, Input, Select } from '@wintermuted/ui-react';
import { ArrowLeft, ArrowRight, Copy, Layers, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { MAX_FRAME_DELAY_MS, frameImage, isFrameDelay, maxFramesFor } from '../domain';
import PixelThumbnail from './PixelThumbnail';
import { playOptionsFor } from './playOptions';
import { PixelEditor } from './usePixelEditor';
import usePlayback from './usePlayback';

interface Props {
  editor: PixelEditor;
}

export default function FramePanel({ editor }: Props): React.JSX.Element {
  const { document, frameIndex } = editor;
  const count = document.frames.length;
  const delayMs = document.frames[frameIndex].delayMs;
  const playback = usePlayback(document, frameIndex);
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

  const select = (index: number) => {
    playback.stop();
    editor.selectFrame(index);
  };

  return (
    <section className="pixel-panel" aria-labelledby="frames-heading">
      <h2 id="frames-heading" className="pixel-panel-title">
        Frames <Badge tone="neutral">{count}</Badge>
      </h2>
      <ol className="pixel-frame-strip" aria-label="Frames">
        {document.frames.map((frame, index) => (
          <li key={index}>
            <Button
              size="sm"
              variant={index === frameIndex ? 'primary' : 'ghost'}
              className="pixel-frame"
              aria-pressed={index === frameIndex}
              aria-label={`Frame ${index + 1}, ${frame.delayMs} ms`}
              onClick={() => select(index)}
            >
              <PixelThumbnail image={frameImage(document, index)} size={40} />
              <span className="pixel-hint">{index + 1}</span>
            </Button>
          </li>
        ))}
      </ol>
      <div className="pixel-frame-controls">
        <Button
          size="sm"
          variant="secondary"
          icon={<Plus size={14} />}
          disabled={!editor.canAddFrame}
          title={`Up to ${maxFramesFor(document)} frames at this size`}
          onClick={editor.addFrame}
        >
          Add
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<Copy size={14} />}
          disabled={!editor.canAddFrame}
          onClick={editor.duplicateFrame}
        >
          Duplicate
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<ArrowLeft size={14} />}
          aria-label="Move frame earlier"
          disabled={frameIndex === 0}
          onClick={() => editor.moveFrame(-1)}
        />
        <Button
          size="sm"
          variant="ghost"
          icon={<ArrowRight size={14} />}
          aria-label="Move frame later"
          disabled={frameIndex === count - 1}
          onClick={() => editor.moveFrame(1)}
        />
        <Button
          size="sm"
          variant="ghost"
          icon={<Trash2 size={14} />}
          aria-label="Delete frame"
          disabled={count === 1}
          onClick={editor.deleteFrame}
        />
        <FieldGroup
          className="pixel-frame-field"
          label="Frame delay (ms)"
          htmlFor="frame-delay"
          error={delayError}
        >
          <Input
            id="frame-delay"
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
        <FieldGroup className="pixel-frame-field" label="Plays" htmlFor="frame-plays">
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
        <Button
          size="sm"
          variant={playback.playing ? 'primary' : 'secondary'}
          icon={playback.playing ? <Pause size={14} /> : <Play size={14} />}
          aria-pressed={playback.playing}
          disabled={count < 2}
          onClick={playback.toggle}
        >
          {playback.playing ? 'Pause' : 'Play'}
        </Button>
        <Button
          size="sm"
          variant={editor.onionSkin ? 'primary' : 'secondary'}
          icon={<Layers size={14} />}
          aria-pressed={editor.onionSkin}
          title="Show the previous frame faintly while drawing"
          onClick={() => editor.setOnionSkin(!editor.onionSkin)}
        >
          Onion skin
        </Button>
      </div>
      {playback.playing && (
        <figure className="pixel-playback" data-testid="playback-preview">
          <PixelThumbnail image={frameImage(document, playback.frame)} size={128} />
          <figcaption className="pixel-hint">
            Frame {playback.frame + 1} of {count} · preview loops; export uses Plays.
          </figcaption>
        </figure>
      )}
    </section>
  );
}
