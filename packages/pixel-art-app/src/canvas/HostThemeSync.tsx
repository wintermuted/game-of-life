import { useEffect } from 'react';
import { ThemePreference, useTheme } from '@wintermuted/ui-react';

/** Returns the theme preference that matches the Copilot host's `data-color-mode` attribute. */
function hostPreference(root: HTMLElement): ThemePreference {
  const mode = root.getAttribute('data-color-mode');
  return mode === 'dark' || mode === 'light' ? mode : 'system';
}

/**
 * Makes the editor chrome follow the Copilot host's light or dark mode, and renders nothing.
 *
 * Artwork colors are document data and are never recolored.
 */
export default function HostThemeSync(): null {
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
