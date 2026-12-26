import { act, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import i18n from '../../../i18n/config';
import { ExploreToast } from './ExploreToast';

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('ExploreToast', () => {
  test('the toast follows a language switch', async () => {
    render(
      <ExploreToast
        toastOpen
        toastMessage={{ key: 'messages.patternUnfavorited', values: { name: 'Glider' } }}
        showFavoritesToastLink={false}
        closeToast={vi.fn()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Removed Glider from favorites');

    await act(() => i18n.changeLanguage('es'));

    expect(screen.getByRole('status')).toHaveTextContent('Se quitó Glider de favoritos');
  });
});
