import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../../i18n/config';
import MovedNotice from './MovedNotice';

/** Shows the notice for a move to game-of-life.jnyeholt.io, with its last day. */
function renderNotice(): void {
  render(
    <MemoryRouter>
      <MovedNotice to="https://game-of-life.jnyeholt.io/" until="2027-03-28" />
    </MemoryRouter>,
  );
}

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('MovedNotice', () => {
  test('shows nothing in a build without a new address', () => {
    const { container } = render(
      <MemoryRouter>
        <MovedNotice />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  test('links to the new address and asks the reader to back up here and restore there', () => {
    renderNotice();
    const notice = screen.getByRole('region', { name: 'New address' });
    expect(notice).toHaveTextContent('Game of Life has moved to game-of-life.jnyeholt.io.');
    expect(notice).toHaveTextContent(
      'Your saved boards stay in this browser, at this address. To keep them, back them up here and restore them at the new address.',
    );
    // The day doesn't move with the reader's time zone.
    expect(notice).toHaveTextContent('This address stops serving the app on March 28, 2027.');

    const address = within(notice).getByRole('link', { name: 'game-of-life.jnyeholt.io' });
    expect(address).toHaveAttribute('href', 'https://game-of-life.jnyeholt.io/');
    expect(address.querySelector('bdi')).toHaveAttribute('translate', 'no');
    expect(within(notice).getByRole('link', { name: 'back them up here' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  test('follows a language switch', async () => {
    renderNotice();
    await act(() => i18n.changeLanguage('es'));
    const notice = screen.getByRole('region', { name: 'Nueva dirección' });
    expect(notice).toHaveTextContent('Juego de la Vida se ha mudado a game-of-life.jnyeholt.io.');
    expect(notice).toHaveTextContent(
      'Esta dirección dejará de servir la aplicación el 28 de marzo de 2027.',
    );
    expect(
      within(notice).getByRole('link', { name: 'haz aquí una copia de seguridad' }),
    ).toHaveAttribute('href', '/settings');
  });
});
