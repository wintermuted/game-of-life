import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { Message, messageText } from '../i18n/message';
import { newDocumentId } from '../storage/files';
import { ArtworkStore } from '../storage/store';
import AssetCreditsPage from './AssetCreditsPage';
import CanvasViewport from './CanvasViewport';
import DocumentPanel from './DocumentPanel';
import FramePanel from './FramePanel';
import GalleryPanel from './GalleryPanel';
import GifExportPanel from './GifExportPanel';
import LanguageSelect from './LanguageSelect';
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
  storeError?: Message | null;
  /** The artwork to open first. Defaults to a new blank artwork named `Untitled`, or its translation. */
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
  const { t } = useTranslation();
  const place = t(`store.${store.kind}`);
  const [initial] = useState(
    () =>
      initialDocument ?? createPixelDocument({ id: newDocumentId(), name: t('document.untitled') }),
  );
  const editor = usePixelEditor(initial, initialRevision === null ? null : initial);
  const confirmDiscard = useCallback(() => confirm(t('app.confirmDiscard')), [confirm, t]);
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
          <h1>{t('app.title')}</h1>
          <p className="wm-app-byline">{t('app.savingTo', { place })}</p>
        </div>
        <LanguageSelect />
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
          {t('app.assetCredits')}
        </Button>
      </header>
      <div className="pixel-messages" aria-live="polite">
        {error && (
          <Alert tone="danger" role="alert" data-testid="storage-error">
            <span>{messageText(t, error)}</span>{' '}
            <span className="pixel-actions">
              {session.conflict ? (
                <Button size="sm" variant="secondary" onClick={() => void session.saveAsCopy()}>
                  {t('app.saveAsCopy')}
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => void session.save()}>
                  {t('app.retrySave')}
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={session.exportJson}>
                {t('app.exportJsonBackup')}
              </Button>
              <Button size="sm" variant="ghost" onClick={session.dismissError}>
                {t('app.dismiss')}
              </Button>
            </span>
          </Alert>
        )}
        {session.readOnly && (
          <Alert tone="warning" data-testid="read-only">
            {t('app.readOnly')}{' '}
            <Button size="sm" variant="secondary" onClick={() => void session.saveAsCopy()}>
              {t('app.saveAsCopy')}
            </Button>
          </Alert>
        )}
        {session.connectionError && (
          <Alert tone="warning" data-testid="connection-error">
            {messageText(t, session.connectionError)}
          </Alert>
        )}
        {session.draftError && (
          <Alert tone="warning" data-testid="draft-error">
            {messageText(t, session.draftError)}
          </Alert>
        )}
      </div>
      <div className="pixel-layout">
        <aside className="pixel-sidebar">
          <DocumentPanel
            editor={editor}
            session={session}
            place={place}
            onNew={() => setNewOpen(true)}
          />
          <Card>
            <CardBody>
              <Tabs
                label={t('app.artworkSources')}
                defaultValue="library"
                items={[
                  {
                    id: 'library',
                    label: (
                      <>
                        {t('app.tabs.library')}{' '}
                        {session.drafts.entries.length > 0 && (
                          <span className="wm-tab-count">
                            {session.drafts.entries.length}
                            <span className="pixel-sr-only">
                              {' '}
                              {t('app.recoverableDrafts', { count: session.drafts.entries.length })}
                            </span>
                          </span>
                        )}
                      </>
                    ),
                    content: (
                      <LibraryPanel
                        session={session}
                        currentId={editor.document.id}
                        place={place}
                        confirmDelete={(name) => confirm(t('app.confirmDelete', { name, place }))}
                      />
                    ),
                  },
                  {
                    id: 'examples',
                    label: t('app.tabs.examples'),
                    content: <GalleryPanel onOpen={session.openExample} />,
                  },
                  {
                    id: 'combine',
                    label: t('app.tabs.combine'),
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
          <Accordion title={t('app.color')} aria-label={t('app.color')} open>
            <Palette color={editor.color} onChange={editor.setColor} />
          </Accordion>
          <ViewPanel view={view} onChange={setView} showThemeSelect={showThemeSelect} />
          <KeyboardHelp />
        </aside>
      </div>
      <Toast
        open={Boolean(notice) && !error}
        message={notice ? messageText(t, notice) : ''}
        onDismiss={dismissNotice}
        dismissLabel={t('app.dismissNotice')}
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
