import { Badge, Button } from '@wintermuted/ui-react';
import { FolderOpen, RotateCcw, Trash2 } from 'lucide-react';
import { ArtworkSession } from './useArtworkSession';

interface Props {
  session: ArtworkSession;
  currentId: string;
  storeLabel: string;
  confirmDelete: (name: string) => boolean;
}

export default function LibraryPanel({
  session,
  currentId,
  storeLabel,
  confirmDelete,
}: Props): React.JSX.Element {
  const { listing, drafts } = session;
  return (
    <section className="pixel-panel" aria-labelledby="library-heading">
      <h2 id="library-heading" className="pixel-panel-title">
        Library <Badge tone="neutral">{storeLabel}</Badge>
      </h2>
      {listing.entries.length === 0 ? (
        <p className="pixel-hint">No saved artwork yet.</p>
      ) : (
        <ul className="pixel-list" aria-label="Saved artwork">
          {listing.entries.map((entry) => (
            <li key={entry.id} className={entry.id === currentId ? 'pixel-list-current' : ''}>
              <span className="pixel-list-name">
                {entry.name}
                <span className="pixel-hint">
                  {' '}
                  {entry.width}×{entry.height}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                icon={<FolderOpen size={14} />}
                aria-label={`Open ${entry.name}`}
                onClick={() => void session.open(entry.id)}
              >
                Open
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 size={14} />}
                aria-label={`Delete ${entry.name}`}
                onClick={() => {
                  if (confirmDelete(entry.name)) void session.remove(entry.id);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {listing.invalidKeys.length > 0 && (
        <p className="pixel-hint" role="status">
          {listing.invalidKeys.length} stored item(s) could not be read and were skipped.
        </p>
      )}
      {drafts.entries.length > 0 && (
        <>
          <h3 className="pixel-subtitle">Recoverable drafts</h3>
          <ul className="pixel-list" aria-label="Recoverable drafts">
            {drafts.entries.map((entry) => (
              <li key={entry.id}>
                <span className="pixel-list-name">{entry.name}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RotateCcw size={14} />}
                  aria-label={`Recover draft ${entry.name}`}
                  onClick={() => void session.recoverDraft(entry.id)}
                >
                  Recover
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 size={14} />}
                  aria-label={`Discard draft ${entry.name}`}
                  onClick={() => void session.discardDraft(entry.id)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
