import { Button, ListGroup, ListItem, Tooltip } from '@wintermuted/ui-react';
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
    <section className="pixel-stack" aria-label="Library">
      {listing.entries.length === 0 ? (
        <div className="wm-empty-state">
          <p>Nothing saved to {storeLabel.toLowerCase()} yet.</p>
        </div>
      ) : (
        <ListGroup aria-label="Saved artwork">
          {listing.entries.map((entry) => (
            <ListItem
              key={entry.id}
              className="pixel-list-row"
              aria-current={entry.id === currentId ? 'true' : undefined}
            >
              <span className="pixel-list-name">
                {entry.name}{' '}
                <span className="pixel-hint">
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
              <Tooltip text="Delete">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 size={14} />}
                  aria-label={`Delete ${entry.name}`}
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
          {listing.invalidKeys.length} stored item(s) could not be read and were skipped.
        </p>
      )}
      {drafts.entries.length > 0 && (
        <div>
          <h4 className="wm-sidebar-section-title">Recoverable drafts</h4>
          <ListGroup aria-label="Recoverable drafts">
            {drafts.entries.map((entry) => (
              <ListItem key={entry.id} className="pixel-list-row">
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
                <Tooltip text="Discard draft">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 size={14} />}
                    aria-label={`Discard draft ${entry.name}`}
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
