import { act, fireEvent, render, screen } from '@testing-library/react';
import i18n from '../../i18n/config';
import Settings from './Settings';

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
  localStorage.clear();
  sessionStorage.clear();
});

describe('Settings', () => {
  test('the storage status line follows a language switch', async () => {
    render(<Settings />);
    fireEvent.click(screen.getByRole('radio', { name: /Session storage/ }));
    expect(screen.getByText('Storage mode updated')).toBeInTheDocument();

    await act(() => i18n.changeLanguage('es'));

    expect(screen.getByText('Modo de almacenamiento actualizado')).toBeInTheDocument();
    expect(screen.queryByText('Storage mode updated')).not.toBeInTheDocument();
  });
});
