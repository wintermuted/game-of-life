import { act, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import i18n from '../../../i18n/config';
import { PlaygroundToast } from './PlaygroundToast';

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('PlaygroundToast', () => {
  test('a toast and the ruleset name inside it follow a language switch', async () => {
    render(
      <PlaygroundToast
        notifications={{
          snackbarOpen: true,
          snackbarMessage: {
            key: 'messages.rulesetApplied',
            values: {
              name: { labelKey: 'rulesetNames.day-and-night', fallback: 'Day & Night' },
              classification: 'B3678/S34678',
            },
          },
          handleSnackbarClose: vi.fn(),
        }}
        presentation={{ settingsHoverPopover: null }}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Applied Day & Night (B3678/S34678)');

    await act(() => i18n.changeLanguage('es'));

    expect(screen.getByRole('status')).toHaveTextContent('Se aplicó Día y Noche (B3678/S34678)');
  });

  test("the dismiss button's name follows a language switch", async () => {
    render(
      <PlaygroundToast
        notifications={{
          snackbarOpen: true,
          snackbarMessage: { key: 'messages.playModeEntered' },
          handleSnackbarClose: vi.fn(),
        }}
        presentation={{ settingsHoverPopover: null }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();

    await act(() => i18n.changeLanguage('es'));

    expect(screen.getByRole('button', { name: 'Descartar' })).toBeInTheDocument();
  });
});
