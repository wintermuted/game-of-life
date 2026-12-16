import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { ThemePreference, ThemeProvider, useTheme } from '@wintermuted/ui-react';
import '@wintermuted/ui-theme/index.css';
import './styles.css';
import { CanvasArtworkStore, readCanvasSession } from './canvas/canvasStore';
import { PixelDocument } from './domain';
import PixelArtApp from './editor/PixelArtApp';

function hostPreference(root: HTMLElement): ThemePreference {
  const mode = root.getAttribute('data-color-mode');
  return mode === 'dark' || mode === 'light' ? mode : 'system';
}

// Follows the Copilot host's light/dark mode for editor chrome only; artwork colors are
// document data and are never recolored.
function HostThemeSync(): null {
  const { setPreference } = useTheme();
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => setPreference(hostPreference(root));
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { attributes: true, attributeFilter: ['data-color-mode'] });
    return () => observer.disconnect();
  }, [setPreference]);
  return null;
}

function renderMessage(message: string): void {
  const root = document.getElementById('root') as HTMLElement;
  root.textContent = message;
}

async function start(): Promise<void> {
  const session = readCanvasSession(window.location);
  if (!session) {
    renderMessage(
      'This canvas link is missing its panel credentials. Reopen the Pixel Art Builder canvas.',
    );
    return;
  }
  const store = new CanvasArtworkStore(session);
  let initialDocument: PixelDocument | undefined;
  let initialRevision: string | null = null;
  let storeError: string | null = null;
  if (session.documentId) {
    const loaded = await store.load(session.documentId);
    if (loaded.ok) {
      initialDocument = loaded.value.document;
      initialRevision = loaded.value.revision;
    } else {
      storeError = `Could not open artwork ${session.documentId}: ${loaded.error} Check the recoverable drafts list.`;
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
