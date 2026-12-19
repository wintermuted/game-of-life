import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Accordion,
  Alert,
  Button,
  Card,
  CardBody,
  Tabs,
  Toast,
  useTheme,
} from '@wintermuted/ui-react';
import { PixelDocument, createPixelDocument } from '../domain';
import { newDocumentId } from '../storage/files';
import { ArtworkStore } from '../storage/store';
import AssetCreditsPage from './AssetCreditsPage';
import CanvasViewport from './CanvasViewport';
import DocumentPanel from './DocumentPanel';
import FramePanel from './FramePanel';
import GalleryPanel from './GalleryPanel';
import GifExportPanel from './GifExportPanel';
import LibraryPanel from './LibraryPanel';
import NewDocumentDialog from './NewDocumentDialog';
import Palette from './Palette';
import KeyboardHelp from './KeyboardHelp';
import SheetWorkspace from './SheetWorkspace';
import Toolbar from './Toolbar';
import useArtworkSession from './useArtworkSession';
import usePixelEditor from './usePixelEditor';
import usePlayback from './usePlayback';
import { ViewSettings, loadViewSettings, saveViewSettings } from './view';
import ViewPanel from './ViewPanel';

/** Props for {@link PixelArtApp}. */
interface Props {
  /** The store that artwork, drafts and the library listing are saved to and loaded from. */
  store: ArtworkStore;
  /** An error from setting up the store, shown until the session reports its own error. */
  storeError?: string | null;
  /** The artwork to open first. Defaults to a new blank artwork named `Untitled`. */
  initialDocument?: PixelDocument;
  /**
   * The stored revision of `initialDocument`. `null`, the default, treats the initial artwork as
   * never saved, so it starts with unsaved changes.
   */
  initialRevision?: string | null;
  /**
   * Called to ask the user to confirm a destructive action, with the question to show. Returns
   * whether the user agreed. Defaults to `window.confirm`.
   */
  confirm?: (message: string) => boolean;
  /** Whether the View panel shows the theme picker. Defaults to `true`. */
  showThemeSelect?: boolean;
}

/**
 * How long a notice toast stays open, in milliseconds. Long enough to read the longest
 * confirmation; errors stay until dismissed.
 */
const NOTICE_MS = 6000;

/** Returns whether a keyboard event target is a text field, where undo and redo stay native. */
function isTextTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/**
 * Shows the Pixel Art Builder: lets the user draw, animate, save, open and export pixel artwork,
 * with keyboard shortcuts for save (Ctrl/Cmd+S), undo and redo, and a warning before leaving the
 * page with unsaved changes. View settings are saved to browser storage.
 */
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
  const [showCredits, setShowCredits] = useState(false);
  const creditsTrigger = useRef<HTMLButtonElement>(null);
  const openedCredits = useRef(false);
  const [view, setViewState] = useState<ViewSettings>(loadViewSettings);
  const setView = useCallback((next: ViewSettings) => {
    setViewState(next);
    saveViewSettings(next);
  }, []);
  const playback = usePlayback(editor.document.frames, editor.frameIndex);
  const { resolvedTheme } = useTheme();
  const { undo, redo } = editor;
  const { save } = session;

  useEffect(() => {
    if (showCredits) return;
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
  }, [undo, redo, save, showCredits]);

  useEffect(() => {
    if (!showCredits && openedCredits.current) creditsTrigger.current?.focus();
  }, [showCredits]);

  useEffect(() => {
    if (!editor.dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [editor.dirty]);

  const error = session.error ?? storeError;
  const { notice, dismissNotice } = session;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(dismissNotice, NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice, dismissNotice]);

  const editorPage = (
    <div className="pixel-app" hidden={showCredits}>
      <header className="pixel-header">
        <div className="wm-app-brand">
          <h1>Pixel Art Builder</h1>
          <p className="wm-app-byline">Saving to {store.label.toLowerCase()}</p>
        </div>
        <Button
          ref={creditsTrigger}
          size="sm"
          variant="ghost"
          onClick={() => {
            playback.stop();
            openedCredits.current = true;
            setShowCredits(true);
          }}
        >
          Asset credits
        </Button>
      </header>
      <div className="pixel-messages" aria-live="polite">
        {error && (
          <Alert tone="danger" role="alert" data-testid="storage-error">
            <span>{error}</span>{' '}
            <span className="pixel-actions">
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
      </div>
      <div className="pixel-layout">
        <aside className="pixel-sidebar">
          <DocumentPanel
            editor={editor}
            session={session}
            storeLabel={store.label}
            onNew={() => setNewOpen(true)}
          />
          <Card>
            <CardBody>
              <Tabs
                label="Artwork sources"
                defaultValue="library"
                items={[
                  {
                    id: 'library',
                    label: (
                      <>
                        Library{' '}
                        {session.drafts.entries.length > 0 && (
                          <span className="wm-tab-count">
                            {session.drafts.entries.length}
                            <span className="pixel-sr-only"> recoverable drafts</span>
                          </span>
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
            </CardBody>
          </Card>
        </aside>
        <main className="pixel-main">
          <Toolbar editor={editor} />
          {editor.document.sheet ? (
            <SheetWorkspace
              key={editor.document.id}
              editor={editor}
              sheet={editor.document.sheet}
              isDark={resolvedTheme === 'dark'}
              view={view}
              hidden={showCredits}
              onExport={(animation) => session.exportGif(1, animation)}
            />
          ) : (
            <>
              <CanvasViewport
                editor={editor}
                isDark={resolvedTheme === 'dark'}
                view={view}
                playback={playback}
              />
              <FramePanel editor={editor} playback={playback} />
            </>
          )}
        </main>
        <aside className="pixel-sidebar pixel-sidebar-right">
          <Accordion title="Color" aria-label="Color" open>
            <Palette color={editor.color} onChange={editor.setColor} />
          </Accordion>
          <ViewPanel view={view} onChange={setView} showThemeSelect={showThemeSelect} />
          <KeyboardHelp />
        </aside>
      </div>
      <Toast
        open={Boolean(notice) && !error}
        message={notice ?? ''}
        onDismiss={dismissNotice}
        dismissLabel="Dismiss notice"
      />
      {newOpen && (
        <NewDocumentDialog
          open={newOpen}
          onClose={() => setNewOpen(false)}
          onCreate={session.createNew}
        />
      )}
    </div>
  );

  return (
    <>
      {editorPage}
      {showCredits && <AssetCreditsPage onBack={() => setShowCredits(false)} />}
    </>
  );
}
