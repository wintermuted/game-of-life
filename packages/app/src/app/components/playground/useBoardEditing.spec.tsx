import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { Game, type LifeGrid } from '@game-of-life/core';
import { useBoardEditing } from './useBoardEditing';

describe('useBoardEditing selection', () => {
  test('ending a selection in the same batch as its last move keeps the last cell', () => {
    const grid: LifeGrid = { '-1,0': '#ff0000', '0,0': '#ff0000', '1,0': '#ff0000' };
    const { result } = renderHook(() =>
      useBoardEditing({
        board: {
          isEditMode: true,
          currentPattern: grid,
          game: new Game(grid),
          replacePattern: vi.fn(),
        },
        metadata: { isSystemPattern: false },
        playback: {
          isGameRunning: false,
          resetBoardStateOverlayState: vi.fn(),
          handleBoardExpansion: vi.fn(),
        },
        presentation: { activeDrawColor: '#00ff00' },
        notifications: { notify: vi.fn() },
      }),
    );

    act(() => {
      result.current.handleSelectionStart('-1,0');
      result.current.handleSelectionChange('0,0');
      result.current.handleSelectionEnd();
    });

    expect(result.current.selectionStartCoordinate).toBe('-1,0');
    expect(result.current.selectionEndCoordinate).toBe('0,0');
    expect(result.current.selectionCount).toBe(2);
  });
});
