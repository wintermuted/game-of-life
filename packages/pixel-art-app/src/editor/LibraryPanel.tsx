import { useTranslation } from 'react-i18next';
import { Button, ListGroup, ListItem, Tooltip } from '@wintermuted/ui-react';
import { FolderOpen, RotateCcw, Trash2 } from 'lucide-react';
import { ArtworkSession } from './useArtworkSession';

/** Props for {@link LibraryPanel}. */
interface Props {
  /** The session that lists, opens and deletes saved artwork and recoverable drafts. */
  session: ArtworkSession;
  /** The id of the open artwork, which the list marks as current. */
  currentId: string;
  /** The name of the place artwork is saved to, in lowercase, shown when nothing is saved yet. */
  place: string;
  /**
   * Called with an artwork's name when the user asks to delete it. Returns `true` to delete it or
   * `false` to keep it.
   */
  confirmDelete: (name: string) => boolean;
}

/**
 * Shows the saved artworks and recoverable drafts, and lets the user open or delete saved artwork
 * and recover or discard drafts.
 */
export default function LibraryPanel({
  session,
  currentId,
  place,
  confirmDelete,
}: Props): React.JSX.Element {
  const { t } = useTranslation();
  const { listing, drafts } = session;
  return (
    <section className="pixel-stack" aria-label={t('library.label')}>
      {listing.entries.length === 0 ? (
        <div className="wm-empty-state">
          <p>{t('library.empty', { place })}</p>
        </div>
      ) : (
        <ListGroup aria-label={t('library.saved')}>
          {listing.entries.map((entry) => (
            <ListItem
              key={entry.id}
              className="pixel-list-row"
              aria-current={entry.id === currentId ? 'true' : undefined}
            >
              <span className="pixel-list-name">
                <span translate="no">{entry.name}</span>{' '}
                <span className="pixel-hint">
                  {t('common.cells', { width: entry.width, height: entry.height })}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                icon={<FolderOpen size={14} />}
                aria-label={t('library.openArtwork', { name: entry.name })}
                onClick={() => void session.open(entry.id)}
              >
                {t('library.open')}
              </Button>
              <Tooltip text={t('library.delete')}>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 size={14} />}
                  aria-label={t('library.deleteArtwork', { name: entry.name })}
                  onClick={() => {
                    if (confirmDelete(entry.name)) void session.remove(entry.id);
                  }}
                />
              </Tooltip>
            </ListItem>
          ))}
        </ListGroup>
      )}
      {listing.invalidKeys.length > 0 && (
        <p className="pixel-hint" role="status">
          {t('library.skipped', { count: listing.invalidKeys.length })}
        </p>
      )}
      {drafts.entries.length > 0 && (
        <div>
          <h4 className="wm-sidebar-section-title">{t('library.drafts')}</h4>
          <ListGroup aria-label={t('library.drafts')}>
            {drafts.entries.map((entry) => (
              <ListItem key={entry.id} className="pixel-list-row">
                <span className="pixel-list-name" translate="no">
                  {entry.name}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RotateCcw size={14} />}
                  aria-label={t('library.recoverDraft', { name: entry.name })}
                  onClick={() => void session.recoverDraft(entry.id)}
                >
                  {t('library.recover')}
                </Button>
                <Tooltip text={t('library.discardTitle')}>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 size={14} />}
                    aria-label={t('library.discardDraft', { name: entry.name })}
                    onClick={() => void session.discardDraft(entry.id)}
                  />
                </Tooltip>
              </ListItem>
            ))}
          </ListGroup>
        </div>
      )}
    </section>
  );
}
