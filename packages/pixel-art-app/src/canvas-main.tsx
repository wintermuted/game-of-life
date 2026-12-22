import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider } from '@wintermuted/ui-react';
import '@wintermuted/ui-theme/index.css';
import './styles.css';
import HostThemeSync from './canvas/HostThemeSync';
import { CanvasArtworkStore, readCanvasSession } from './canvas/canvasStore';
import { PixelDocument } from './domain';
import PixelArtApp from './editor/PixelArtApp';
import i18n from './i18n/config';
import { Message, failureMessage } from './i18n/message';

/** Replaces the page with a plain text message. */
function renderMessage(message: string): void {
  const root = document.getElementById('root') as HTMLElement;
  root.textContent = message;
}

/**
 * Starts the canvas panel editor: reads the panel credentials from the URL, loads the
 * requested artwork from the canvas server, and renders the editor.
 */
async function start(): Promise<void> {
  const session = readCanvasSession(window.location);
  if (!session) {
    renderMessage(i18n.t('messages.missingCredentials'));
    return;
  }
  const store = new CanvasArtworkStore(session);
  let initialDocument: PixelDocument | undefined;
  let initialRevision: string | null = null;
  let storeError: Message | null = null;
  if (session.documentId) {
    const loaded = await store.load(session.documentId);
    if (loaded.ok) {
      initialDocument = loaded.value.document;
      initialRevision = loaded.value.revision;
    } else {
      storeError = {
        key: 'messages.startupCanvas',
        values: { id: session.documentId, detail: failureMessage(loaded) },
      };
    }
  }
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <ThemeProvider storageKey="pixel-art:canvas-theme">
        <HostThemeSync />
        <PixelArtApp
          store={store}
          storeError={storeError}
          initialDocument={initialDocument}
          initialRevision={initialRevision}
          showThemeSelect={false}
        />
      </ThemeProvider>
    </React.StrictMode>,
  );
}

void start();
