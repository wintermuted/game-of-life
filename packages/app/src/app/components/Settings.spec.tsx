import { act, fireEvent, render, screen, within } from '@testing-library/react';
import i18n from '../../i18n/config';
import Settings from './Settings';

/** Returns the status line of the Browser Storage section. */
function storageStatus(): HTMLElement {
  return within(screen.getByRole('region', { name: 'Browser Storage' })).getByRole('status');
}

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
  localStorage.clear();
  sessionStorage.clear();
});

describe('Settings', () => {
  test('announces each storage action from a status line that is always there', () => {
    render(<Settings />);
    const status = storageStatus();
    expect(status).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole('radio', { name: /Session storage/ }));
    expect(status).toHaveTextContent('Storage mode updated');

    fireEvent.click(screen.getByRole('button', { name: 'Clear active storage data' }));
    expect(status).toHaveTextContent('Active storage data cleared');
    expect(storageStatus()).toBe(status);
  });

  test('replaces the text when an action repeats its message, so it is announced again', () => {
    render(<Settings />);
    const status = storageStatus();
    fireEvent.click(screen.getByRole('radio', { name: /Session storage/ }));
    const first = status.firstElementChild;
    expect(first).toHaveTextContent('Storage mode updated');

    fireEvent.click(screen.getByRole('radio', { name: /Local storage/ }));

    expect(status).toHaveTextContent('Storage mode updated');
    expect(status.firstElementChild).not.toBe(first);
  });

  test('the storage status line follows a language switch', async () => {
    render(<Settings />);
    fireEvent.click(screen.getByRole('radio', { name: /Session storage/ }));
    expect(screen.getByText('Storage mode updated')).toBeInTheDocument();

    await act(() => i18n.changeLanguage('es'));

    expect(screen.getByText('Modo de almacenamiento actualizado')).toBeInTheDocument();
    expect(screen.queryByText('Storage mode updated')).not.toBeInTheDocument();
  });
});
