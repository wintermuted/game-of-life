import { fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import i18n from '../../i18n/config';
import AppSwitcher from './AppSwitcher';

/** Renders the switcher and returns queries for the content of its shadow root. */
function renderSwitcher() {
  const { container } = render(<AppSwitcher />);
  const root = container.querySelector('wm-app-switcher')!.shadowRoot!;
  return within(root as unknown as HTMLElement);
}

describe('AppSwitcher', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('requests the app list only once the button is used', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      Response.json([
        { id: 'new-app', name: 'New App', url: 'https://new-app.jnyeholt.io/' },
      ]),
    );
    vi.stubGlobal('fetch', fetchSpy);
    const switcher = renderSwitcher();
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.click(switcher.getByRole('button', { name: 'Apps' }));

    expect(await switcher.findByRole('link', { name: 'New App' })).toHaveAttribute(
      'href',
      'https://new-app.jnyeholt.io/',
    );
    expect(fetchSpy.mock.calls[0]?.[0]).toBe('https://jnyeholt.io/apps.json');
  });

  test("keeps its keys from the page's shortcuts", () => {
    const shortcut = vi.fn();
    window.addEventListener('keydown', shortcut);
    const button = renderSwitcher().getByRole('button', { name: 'Apps' });

    fireEvent.keyDown(button, { code: 'KeyK', key: 'k', composed: true });
    window.removeEventListener('keydown', shortcut);

    expect(shortcut).not.toHaveBeenCalled();
  });

  test('opens the drawer with a translated close button', () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const switcher = renderSwitcher();
    const button = switcher.getByRole('button', { name: 'Apps' });

    fireEvent.click(button);
    fireEvent.click(switcher.getByRole('button', { name: 'Close' }));

    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test('uses the Spanish close label', async () => {
    await i18n.changeLanguage('es');
    try {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
      const switcher = renderSwitcher();
      fireEvent.click(switcher.getByRole('button', { name: 'Aplicaciones' }));
      expect(switcher.getByRole('button', { name: 'Cerrar' })).toBeVisible();
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
