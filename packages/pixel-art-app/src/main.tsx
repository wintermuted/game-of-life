import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider } from '@wintermuted/ui-react';
import '@wintermuted/ui-theme/index.css';
import './styles.css';
import './i18n/config';
import { Message, causeMessage } from './i18n/message';
import PixelArtApp from './editor/PixelArtApp';
import { BrowserArtworkStore, createBrowserStore } from './storage/store';
import { LocalPixelLibrary } from './storage/localLibrary';

const THEME_KEY = 'pixel-art:theme';

/**
 * Returns a store kept in memory for this tab, which keeps the editor usable (with JSON
 * export) when `localStorage` is blocked.
 */
function unavailableStore(): BrowserArtworkStore {
  const memory = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return memory.size;
    },
    clear: () => memory.clear(),
    getItem: (key) => memory.get(key) ?? null,
    key: (index) => [...memory.keys()][index] ?? null,
    removeItem: (key) => void memory.delete(key),
    setItem: (key, value) => void memory.set(key, value),
  };
  return new BrowserArtworkStore(new LocalPixelLibrary(storage));
}

const created = createBrowserStore();
const store = created instanceof BrowserArtworkStore ? created : unavailableStore();
const storeError: Message | null =
  created instanceof BrowserArtworkStore
    ? null
    : { key: 'messages.startupStorage', values: { detail: causeMessage(created) } };

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ThemeProvider storageKey={THEME_KEY}>
      <PixelArtApp store={store} storeError={storeError} />
    </ThemeProvider>
  </React.StrictMode>,
);
