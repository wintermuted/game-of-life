import { fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import '../../i18n/config';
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

    fireEvent.keyDown(button, { code: 'Space', key: ' ', composed: true });
    window.removeEventListener('keydown', shortcut);

    expect(shortcut).not.toHaveBeenCalled();
  });
});
