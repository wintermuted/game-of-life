import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Tabs, ThemeSelect, useTheme } from '@wintermuted/ui-react';
import { PixelDocument, createPixelDocument } from '../domain';
import { newDocumentId } from '../storage/files';
import { ArtworkStore } from '../storage/store';
import CanvasViewport from './CanvasViewport';
import DocumentPanel from './DocumentPanel';
import FramePanel from './FramePanel';
import GalleryPanel from './GalleryPanel';
import GifExportPanel from './GifExportPanel';
import LibraryPanel from './LibraryPanel';
import NewDocumentDialog from './NewDocumentDialog';
import Palette from './Palette';
import KeyboardHelp from './KeyboardHelp';
import Toolbar from './Toolbar';
import useArtworkSession from './useArtworkSession';
import usePixelEditor from './usePixelEditor';
import usePlayback from './usePlayback';
import { ViewSettings, loadViewSettings, saveViewSettings } from './view';
import ViewPanel from './ViewPanel';

interface Props {
  store: ArtworkStore;
  storeError?: string | null;
  initialDocument?: PixelDocument;
  initialRevision?: string | null;
  confirm?: (message: string) => boolean;
  showThemeSelect?: boolean;
}

function isTextTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

export default function PixelArtApp({
  store,
  storeError = null,
  initialDocument,
  initialRevision = null,
  confirm = (message) => window.confirm(message),
  showThemeSelect = true,
}: Props): React.JSX.Element {
  const [initial] = useState(
    () => initialDocument ?? createPixelDocument({ id: newDocumentId(), name: 'Untitled' }),
  );
  const editor = usePixelEditor(initial, initialRevision === null ? null : initial);
  const confirmDiscard = useCallback(
    () => confirm('Discard unsaved changes to the current artwork?'),
    [confirm],
  );
  const session = useArtworkSession(store, editor, confirmDiscard, initialRevision);
  const [newOpen, setNewOpen] = useState(false);
  const [view, setViewState] = useState<ViewSettings>(loadViewSettings);
  const setView = useCallback((next: ViewSettings) => {
    setViewState(next);
    saveViewSettings(next);
  }, []);
  const playback = usePlayback(editor.document, editor.frameIndex);
  const { resolvedTheme } = useTheme();
  const { undo, redo } = editor;
  const { save } = session;

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        void save();
        return;
      }
      if (isTextTarget(event.target)) return;
      if (key === 'z' && !event.shiftKey) undo();
      else if ((key === 'z' && event.shiftKey) || key === 'y') redo();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo, save]);

  useEffect(() => {
    if (!editor.dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [editor.dirty]);

  const error = session.error ?? storeError;

  return (
    <div className="pixel-app">
      <header className="pixel-header">
        <h1 className="pixel-title">Pixel Art Builder</h1>
        <span className="pixel-hint">Saving to: {store.label}</span>
        {showThemeSelect && (
          <div className="pixel-theme">
            <ThemeSelect label="Theme" />
          </div>
        )}
      </header>
      <div className="pixel-messages" aria-live="polite">
        {error && (
          <Alert tone="danger" role="alert" data-testid="storage-error">
            <span>{error}</span>{' '}
            <span className="pixel-alert-actions">
              {session.conflict ? (
                <Button size="sm" variant="secondary" onClick={() => void session.saveAsCopy()}>
                  Save as copy
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => void session.save()}>
                  Retry save
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={session.exportJson}>
                Export JSON backup
              </Button>
              <Button size="sm" variant="ghost" onClick={session.dismissError}>
                Dismiss
              </Button>
            </span>
          </Alert>
        )}
        {session.readOnly && (
          <Alert tone="warning" data-testid="read-only">
            Another canvas panel is editing this artwork, so this panel cannot save it or back up
            drafts. Save as a copy to keep your changes.{' '}
            <Button size="sm" variant="secondary" onClick={() => void session.saveAsCopy()}>
              Save as copy
            </Button>
          </Alert>
        )}
        {session.connectionError && (
          <Alert tone="warning" data-testid="connection-error">
            {session.connectionError}
          </Alert>
        )}
        {session.draftError && (
          <Alert tone="warning" data-testid="draft-error">
            {session.draftError}
          </Alert>
        )}
        {session.notice && !error && (
          <Alert tone="success">
            {session.notice}{' '}
            <Button size="sm" variant="ghost" onClick={session.dismissNotice}>
              Dismiss
            </Button>
          </Alert>
        )}
      </div>
      <div className="pixel-layout">
        <aside className="pixel-sidebar">
          <DocumentPanel
            editor={editor}
            session={session}
            storeLabel={store.label}
            onNew={() => setNewOpen(true)}
          />
          <Tabs
            className="pixel-panel pixel-side-tabs"
            label="Artwork sources"
            defaultValue="library"
            items={[
              {
                id: 'library',
                label: (
                  <>
                    Library{' '}
                    {session.drafts.entries.length > 0 && (
                      <Badge tone="warning" title="Recoverable drafts">
                        {session.drafts.entries.length}
                      </Badge>
                    )}
                  </>
                ),
                content: (
                  <LibraryPanel
                    session={session}
                    currentId={editor.document.id}
                    storeLabel={store.label}
                    confirmDelete={(name) =>
                      confirm(`Delete "${name}" from ${store.label.toLowerCase()}?`)
                    }
                  />
                ),
              },
              {
                id: 'examples',
                label: 'Examples',
                content: <GalleryPanel onOpen={session.openExample} />,
              },
              {
                id: 'combine',
                label: 'Combine',
                content: <GifExportPanel store={store} entries={session.listing.entries} />,
              },
            ]}
          />
        </aside>
        <main className="pixel-main">
          <Toolbar editor={editor} />
          <CanvasViewport
            editor={editor}
            isDark={resolvedTheme === 'dark'}
            view={view}
            playback={playback}
          />
          <FramePanel editor={editor} playback={playback} />
        </main>
        <aside className="pixel-sidebar pixel-sidebar-right">
          <section className="pixel-panel" aria-labelledby="palette-heading">
            <h2 id="palette-heading" className="pixel-panel-title">
              Color
            </h2>
            <Palette color={editor.color} onChange={editor.setColor} />
          </section>
          <ViewPanel view={view} onChange={setView} />
          <KeyboardHelp />
        </aside>
      </div>
      {newOpen && (
        <NewDocumentDialog
          open={newOpen}
          onClose={() => setNewOpen(false)}
          onCreate={session.createNew}
        />
      )}
    </div>
  );
}
