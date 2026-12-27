import { act, render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import type { ComponentProps } from 'react';
import { DEFAULT_RULES, type LifeGrid } from '@game-of-life/core';
import type { AccountBoardRecord } from '@game-of-life/api';
import { IdentityContext } from '../identity/useIdentity';
import * as accountApi from '../identity/boards';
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
vi.mock('@game-of-life/ui-controls', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@game-of-life/ui-controls')>()),
  GridControls: () => null,
  RulesPanel: () => null,
}));
vi.mock('@game-of-life/ui-patterns', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@game-of-life/ui-patterns')>()),
  PatternInput: () => null,
  PatternSelector: () => null,
  PatternPreview: () => null,
}));

const block: LifeGrid = {
  '0,0': '#ff0000',
  '1,0': '#ff0000',
  '0,1': '#ff0000',
  '1,1': '#ff0000',
};

describe('Home account board handoff', () => {
  beforeEach(() => {
    localStorage.clear();
    captures.grid = null;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });
  test('opens the account board handed over by My boards once, without listing first', async () => {
    const record: AccountBoardRecord = {
      id: '00000000-0000-4000-8000-000000000002',
      title: 'From My boards',
      revision: 3,
      updatedAt: new Date().toISOString(),
      grid: block,
      rules: DEFAULT_RULES,
      rulesLocked: false,
    };
    const load = vi.spyOn(accountApi, 'loadAccountBoard').mockResolvedValue(record);
    window.history.replaceState({}, '', '/play?mode=edit&pattern=e30%3D');
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/play',
            search: '?pattern=e30%3D&mode=edit',
            state: { accountBoard: record.id },
          },
        ]}
      >
        <IdentityContext.Provider
          value={{
            status: 'authenticated',
            session: { authenticated: true, app: 'a', csrf: 'csrf', userId: 'one' },
            pending: false,
            failed: false,
            refresh: async (): Promise<void> => {},
            start: async (): Promise<void> => {},
            warning: false,
            continuing: false,
            staySignedIn: async (): Promise<void> => {},
          }}
        >
          <Home />
        </IdentityContext.Provider>
      </MemoryRouter>,
    );
    await act(async () => {});
    await act(async () => {});
    if (!captures.grid) throw new Error('Grid not mounted');
    expect(captures.grid.game.getStatus()).toStrictEqual(block);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0][1]).toBe(record.id);
    expect(window.location.search).toBe('?mode=edit');
  });
});
