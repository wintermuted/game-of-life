import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Button,
  FieldGroup,
  Input,
  ListGroup,
  ListItem,
  Select,
  Tooltip,
} from '@wintermuted/ui-react';
import { ArrowDown, ArrowUp, Download, Plus, Trash2, X } from 'lucide-react';
import { MAX_NAME_LENGTH, MIN_GIF_DELAY_MS, PNG_SCALES, PngScale } from '../domain';
import { messageText } from '../i18n/message';
import { LibraryEntry } from '../storage/localLibrary';
import { ArtworkStore } from '../storage/store';
import { playOptionsFor } from './playOptions';
import useGifSequence from './useGifSequence';

/** Props for {@link GifExportPanel}. */
interface Props {
  /** The store the saved artworks are loaded from. */
  store: ArtworkStore;
  /** The saved artworks the user can add as frames. */
  entries: LibraryEntry[];
}

/**
 * Lets the user join saved artworks, in order, into one animated GIF, set its name, frame delay,
 * play count and scale, preview it and download it.
 */
export default function GifExportPanel({ store, entries }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const gif = useGifSequence(store, entries);
  const { frames, settings, setSettings } = gif;
  const addable = entries.filter(gif.canAdd);
  const [selected, setSelected] = useState('');
  const pick = addable.find((entry) => entry.id === selected) ?? addable[0];
  const [first] = frames;

  return (
    <section className="pixel-stack" aria-label={t('gif.label')}>
      <p className="pixel-hint">{t('gif.hint')}</p>
      {entries.length === 0 ? (
        <div className="wm-empty-state">
          <p>{t('gif.empty')}</p>
        </div>
      ) : (
        <>
          <FieldGroup label={t('gif.artwork')} htmlFor="gif-frame-artwork">
            <Select
              id="gif-frame-artwork"
              value={pick?.id ?? ''}
              disabled={!pick}
              onChange={(event) => setSelected(event.target.value)}
            >
              {addable.map((entry) => (
                <option key={entry.id} value={entry.id} translate="no">
                  {t('gif.artworkOption', {
                    name: entry.name,
                    width: entry.width,
                    height: entry.height,
                  })}
                </option>
              ))}
            </Select>
          </FieldGroup>
          <div className="pixel-actions">
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus size={14} />}
              disabled={!pick}
              onClick={() => pick && gif.add(pick)}
            >
              {t('gif.add')}
            </Button>
          </div>
        </>
      )}
      {first && (
        <p className="pixel-hint">
          {t('gif.sameSize', { width: first.width, height: first.height })}
        </p>
      )}
      {frames.length > 0 && (
        <>
          <ListGroup as="ol" aria-label={t('gif.frames')}>
            {frames.map((frame, index) => (
              <ListItem key={`${frame.id}-${index}`} className="pixel-list-row">
                <span className="pixel-list-name" translate="no">
                  {t('gif.frameName', { number: index + 1, name: frame.name })}
                </span>
                <Tooltip text={t('gif.moveUp')}>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<ArrowUp size={14} />}
                    aria-label={t('gif.moveFrameUp', { number: index + 1 })}
                    disabled={index === 0}
                    onClick={() => gif.move(index, -1)}
                  />
                </Tooltip>
                <Tooltip text={t('gif.moveDown')}>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<ArrowDown size={14} />}
                    aria-label={t('gif.moveFrameDown', { number: index + 1 })}
                    disabled={index === frames.length - 1}
                    onClick={() => gif.move(index, 1)}
                  />
                </Tooltip>
                <Tooltip text={t('gif.remove')}>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<X size={14} />}
                    aria-label={t('gif.removeFrame', { number: index + 1 })}
                    onClick={() => gif.remove(index)}
                  />
                </Tooltip>
              </ListItem>
            ))}
          </ListGroup>
          <div className="pixel-actions">
            <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={gif.clear}>
              {t('gif.clear')}
            </Button>
          </div>
        </>
      )}
      <FieldGroup label={t('gif.name')} htmlFor="gif-name">
        <Input
          id="gif-name"
          value={settings.name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(event) => setSettings({ ...settings, name: event.target.value })}
        />
      </FieldGroup>
      <div className="pixel-fields">
        <FieldGroup label={t('common.frameDelay')} htmlFor="gif-delay">
          <Input
            id="gif-delay"
            type="number"
            min={MIN_GIF_DELAY_MS}
            step={10}
            value={String(settings.delayMs)}
            onChange={(event) => setSettings({ ...settings, delayMs: Number(event.target.value) })}
          />
        </FieldGroup>
        <FieldGroup label={t('common.plays')} htmlFor="gif-plays">
          <Select
            id="gif-plays"
            value={String(settings.plays)}
            onChange={(event) => setSettings({ ...settings, plays: Number(event.target.value) })}
          >
            {playOptionsFor(t).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </FieldGroup>
      </div>
      <FieldGroup label={t('gif.scale')} htmlFor="gif-scale">
        <Select
          id="gif-scale"
          value={String(settings.scale)}
          onChange={(event) =>
            setSettings({ ...settings, scale: Number(event.target.value) as PngScale })
          }
        >
          {PNG_SCALES.map((option) => (
            <option key={option} value={option}>
              {first
                ? t('gif.scaleSize', {
                    scale: option,
                    width: first.width * option,
                    height: first.height * option,
                  })
                : t('gif.scaleOption', { scale: option })}
            </option>
          ))}
        </Select>
      </FieldGroup>
      <div className="pixel-actions">
        <Button
          variant="secondary"
          size="sm"
          icon={<Download size={16} />}
          disabled={frames.length === 0 || gif.busy || gif.error !== null}
          onClick={() => void gif.exportGif()}
        >
          {t('gif.export')}
        </Button>
      </div>
      {gif.error && (
        <Alert tone="danger" role="alert" data-testid="gif-error">
          {messageText(t, gif.error)}
        </Alert>
      )}
      {gif.previewUrl && (
        <img className="pixel-gif-preview" src={gif.previewUrl} alt={t('gif.preview')} />
      )}
    </section>
  );
}
