import { useState } from 'react';
import { Alert, Button, FieldGroup, Input, Select } from '@wintermuted/ui-react';
import { ArrowDown, ArrowUp, Download, Plus, Trash2, X } from 'lucide-react';
import { MAX_NAME_LENGTH, MIN_GIF_DELAY_MS, PNG_SCALES, PngScale } from '../domain';
import { LibraryEntry } from '../storage/localLibrary';
import { ArtworkStore } from '../storage/store';
import useGifSequence from './useGifSequence';

interface Props {
  store: ArtworkStore;
  entries: LibraryEntry[];
}

const PLAY_OPTIONS = [
  { value: 0, label: 'Forever' },
  { value: 1, label: 'Once' },
  { value: 2, label: '2 times' },
  { value: 3, label: '3 times' },
  { value: 5, label: '5 times' },
];

export default function GifExportPanel({ store, entries }: Props): React.JSX.Element {
  const gif = useGifSequence(store, entries);
  const { frames, settings, setSettings } = gif;
  const addable = entries.filter(gif.canAdd);
  const [selected, setSelected] = useState('');
  const pick = addable.find((entry) => entry.id === selected) ?? addable[0];
  const [first] = frames;

  return (
    <section className="pixel-panel" aria-labelledby="gif-heading">
      <h2 id="gif-heading" className="pixel-panel-title">
        Animated GIF
      </h2>
      {entries.length === 0 ? (
        <p className="pixel-hint">Save artwork to the library to use it as GIF frames.</p>
      ) : (
        <div className="pixel-export-row">
          <FieldGroup label="Frame artwork" htmlFor="gif-frame-artwork">
            <Select
              id="gif-frame-artwork"
              value={pick?.id ?? ''}
              disabled={!pick}
              onChange={(event) => setSelected(event.target.value)}
            >
              {addable.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} ({entry.width}×{entry.height})
                </option>
              ))}
            </Select>
          </FieldGroup>
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus size={14} />}
            disabled={!pick}
            onClick={() => pick && gif.add(pick)}
          >
            Add frame
          </Button>
        </div>
      )}
      {first && (
        <p className="pixel-hint">
          Frames must be {first.width}×{first.height}, like the first frame.
        </p>
      )}
      {frames.length > 0 && (
        <>
          <ol className="pixel-list" aria-label="GIF frames">
            {frames.map((frame, index) => (
              <li key={`${frame.id}-${index}`}>
                <span className="pixel-list-name">
                  {index + 1}. {frame.name}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ArrowUp size={14} />}
                  aria-label={`Move frame ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() => gif.move(index, -1)}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ArrowDown size={14} />}
                  aria-label={`Move frame ${index + 1} down`}
                  disabled={index === frames.length - 1}
                  onClick={() => gif.move(index, 1)}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<X size={14} />}
                  aria-label={`Remove frame ${index + 1}`}
                  onClick={() => gif.remove(index)}
                />
              </li>
            ))}
          </ol>
          <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={gif.clear}>
            Clear frames
          </Button>
        </>
      )}
      <FieldGroup label="GIF name" htmlFor="gif-name">
        <Input
          id="gif-name"
          value={settings.name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(event) => setSettings({ ...settings, name: event.target.value })}
        />
      </FieldGroup>
      <div className="pixel-new-dimensions">
        <FieldGroup label="Frame delay (ms)" htmlFor="gif-delay">
          <Input
            id="gif-delay"
            type="number"
            min={MIN_GIF_DELAY_MS}
            step={10}
            value={String(settings.delayMs)}
            onChange={(event) => setSettings({ ...settings, delayMs: Number(event.target.value) })}
          />
        </FieldGroup>
        <FieldGroup label="Plays" htmlFor="gif-plays">
          <Select
            id="gif-plays"
            value={String(settings.plays)}
            onChange={(event) => setSettings({ ...settings, plays: Number(event.target.value) })}
          >
            {PLAY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </FieldGroup>
      </div>
      <div className="pixel-export-row">
        <FieldGroup label="GIF scale" htmlFor="gif-scale">
          <Select
            id="gif-scale"
            value={String(settings.scale)}
            onChange={(event) =>
              setSettings({ ...settings, scale: Number(event.target.value) as PngScale })
            }
          >
            {PNG_SCALES.map((option) => (
              <option key={option} value={option}>
                {option}×{first ? ` (${first.width * option} × ${first.height * option})` : ''}
              </option>
            ))}
          </Select>
        </FieldGroup>
        <Button
          variant="secondary"
          size="sm"
          icon={<Download size={16} />}
          disabled={frames.length === 0 || gif.busy || gif.error !== null}
          onClick={() => void gif.exportGif()}
        >
          Export GIF
        </Button>
      </div>
      {gif.error && (
        <Alert tone="danger" role="alert" data-testid="gif-error">
          {gif.error}
        </Alert>
      )}
      {gif.previewUrl && (
        <img className="pixel-gif-preview" src={gif.previewUrl} alt="Animated GIF preview" />
      )}
    </section>
  );
}
