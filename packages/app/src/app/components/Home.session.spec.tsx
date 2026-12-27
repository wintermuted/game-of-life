import { act, render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, test, expect, afterEach } from 'vitest';
import type { ComponentProps } from 'react';
import { encodeGridToBase64 } from '@game-of-life/util';
import { IdentityContext } from '../identity/useIdentity';
import Home from './Home';

const captures = vi.hoisted(() => ({
  grid: null as ComponentProps<typeof import('@game-of-life/ui-grid').Grid> | null,
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string): string => key }),
  Trans: ({ i18nKey }: { i18nKey: string }): string => i18nKey,
}));
vi.mock('@game-of-life/ui-grid', () => ({
  Grid: (props: NonNullable<typeof captures.grid>) => {
    props.game.getStatus();
    captures.grid = props;
    return null;
  },
}));
vi.mock('@game-of-life/ui-controls', async (original) => ({
  ...(await original<typeof import('@game-of-life/ui-controls')>()),
  GridControls: () => null,
  RulesPanel: () => null,
}));
vi.mock('@game-of-life/ui-patterns', async (original) => ({
  ...(await original<typeof import('@game-of-life/ui-patterns')>()),
  PatternInput: () => null,
  PatternSelector: () => null,
  PatternPreview: () => null,
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
test('idle expiry and authority outage preserve unsaved colored cells and the mounted game', () => {
  vi.useFakeTimers();
  const grid = { '0,0': '#123456', '1,0': '#abcdef' };
  window.history.replaceState({}, '', `/play?mode=edit&pattern=${encodeGridToBase64(grid)}`);
  function editor(status: 'authenticated' | 'anonymous' | 'unavailable'): React.JSX.Element {
    return (
      <MemoryRouter>
        <IdentityContext.Provider
          value={{
            status,
            pending: false,
            failed: status === 'unavailable',
            ...(status === 'authenticated'
              ? {
                  session: { authenticated: true, app: 'a', csrf: 'csrf', userId: 'player' },
                }
              : {}),
            refresh: async (): Promise<void> => {},
            start: async (): Promise<void> => {},
            warning: false,
            continuing: false,
            staySignedIn: async (): Promise<void> => {},
          }}
        >
          <Home />
        </IdentityContext.Provider>
      </MemoryRouter>
    );
  }
  const view = render(editor('authenticated'));
  const props = captures.grid;
  if (!props) throw new Error('Grid did not mount.');
  act(() => props.onCellPaint?.('10,10', '#00ff00'));
  const game = captures.grid?.game;
  const storage = Object.fromEntries(Object.entries(localStorage));
  for (const status of ['unavailable', 'anonymous'] as const) {
    view.rerender(editor(status));
    expect(captures.grid?.game).toBe(game);
    expect(captures.grid?.game.getStatus()).toStrictEqual({ ...grid, '10,10': '#00ff00' });
    expect(Object.fromEntries(Object.entries(localStorage))).toStrictEqual(storage);
  }
});
