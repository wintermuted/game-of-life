import { act, renderHook } from '@testing-library/react';
import type { LifeGrid } from '@game-of-life/core';
import { usePlaygroundBoard } from './usePlaygroundBoard';

describe('usePlaygroundBoard rebuilds', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/play');
  });

  test('every render after a new pattern hands out a game built from it', () => {
    const rendered: Array<{ pattern: LifeGrid; status: LifeGrid }> = [];
    const { result } = renderHook(() => {
      const board = usePlaygroundBoard();
      rendered.push({ pattern: board.currentPattern, status: { ...board.game.getStatus() } });
      return board;
    });
    const next: LifeGrid = { '3,3': '#ff0000', '4,3': '#ff0000' };

    rendered.length = 0;
    act(() => result.current.replacePattern(next));

    expect(rendered.length).toBeGreaterThan(0);
    for (const { pattern, status } of rendered) {
      expect(status).toStrictEqual(pattern);
    }
    expect(result.current.getGame()).toBe(result.current.game);
    expect(result.current.generation).toBe(0);
    expect(result.current.stats.liveCells).toBe(2);
  });
});
