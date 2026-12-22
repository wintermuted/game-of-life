import { useMemo, useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { Game, type LifeGrid } from '@game-of-life/core';
import { mergeGridAtCoordinate } from '@game-of-life/util';
import { Grid } from '@game-of-life/ui-grid';

const block: LifeGrid = {
  '0,0': '#ff0000',
  '1,0': '#ff0000',
  '0,1': '#ff0000',
  '1,1': '#ff0000',
};

interface BoardProps {
  tool: 'pencil' | 'stamp' | 'selection';
  isEditMode?: boolean;
  onStamp?: (coordinate: string) => void;
  onInsert?: (coordinate: string) => void;
  onSelectionStart?: (coordinate: string) => void;
  onSelectionChange?: (coordinate: string) => void;
  onSelectionEnd?: () => void;
}

function Board({
  tool,
  isEditMode = true,
  onStamp,
  onInsert,
  ...selection
}: BoardProps): React.JSX.Element {
  const [grid, setGrid] = useState<LifeGrid>({});
  const game = useMemo(() => new Game(grid), [grid]);

  return (
    <Grid
      game={game}
      isEditMode={isEditMode}
      activeEditTool={tool}
      activeDrawColor="#123456"
      stampPattern={block}
      showBirthDeathPreview={false}
      onCellPaint={(coordinate, color) =>
        setGrid((previous) => {
          const next = { ...previous };
          if (color) next[coordinate] = color;
          else delete next[coordinate];
          return next;
        })
      }
      onStampPatternAtCoordinate={(coordinate) => {
        onStamp?.(coordinate);
        setGrid((previous) => mergeGridAtCoordinate(previous, block, coordinate));
      }}
      onContextCoordinateRequest={onInsert}
      {...selection}
    />
  );
}

function focusBoard(): HTMLElement {
  const board = screen.getByRole('application', { name: 'Game board' });
  act(() => board.focus());
  return board;
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(328);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(168);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('board keyboard use', () => {
  test('describes the board, and paints and clears a cell from the keyboard', () => {
    render(<Board tool="pencil" />);
    const board = focusBoard();
    expect(board).toHaveAccessibleDescription(
      /^Generation 0, 0 live cells\. Cursor at \(0, 0\), empty cell\. Arrow keys move/,
    );

    fireEvent.keyDown(board, { key: 'ArrowRight' });
    expect(screen.getByRole('status')).toHaveTextContent('Cursor at (1, 0), empty cell.');
    fireEvent.keyDown(board, { key: 'Enter' });
    expect(screen.getByRole('status')).toHaveTextContent('Cursor at (1, 0), live cell.');
    expect(board).toHaveAccessibleDescription(/^Generation 0, 1 live cell\. Cursor at \(1, 0\)/);

    fireEvent.keyDown(board, { key: 'Enter' });
    expect(screen.getByRole('status')).toHaveTextContent('Cursor at (1, 0), empty cell.');
    expect(board).toHaveAccessibleDescription(/^Generation 0, 0 live cells\./);
  });

  test('stamps the selected pattern at the cursor', () => {
    const onStamp = vi.fn();
    render(<Board tool="stamp" onStamp={onStamp} />);
    const board = focusBoard();

    fireEvent.keyDown(board, { key: 'ArrowDown', shiftKey: true });
    fireEvent.keyDown(board, { key: 'Enter' });

    expect(onStamp).toHaveBeenCalledExactlyOnceWith('0,-10');
    expect(board).toHaveAccessibleDescription(/^Generation 0, 4 live cells\./);
    expect(screen.getByRole('status')).toHaveTextContent('Cursor at (0, -10), live cell.');
  });

  test('pans the view to keep the cursor on the board', () => {
    const { container } = render(<Board tool="pencil" />);
    const board = focusBoard();
    const readout = container.querySelector('.grid-overlay-readout');

    fireEvent.keyDown(board, { key: 'ArrowUp', shiftKey: true });
    expect(readout).toHaveTextContent('Center: (0, 0)');
    fireEvent.keyDown(board, { key: 'ArrowUp', shiftKey: true });
    expect(readout).toHaveTextContent('Center: (0, 10)');
    expect(screen.getByRole('status')).toHaveTextContent('Cursor at (0, 20), empty cell.');
  });

  test('keeps the cursor on the nearest visible cell when the view pans away from it', () => {
    render(<Board tool="pencil" />);
    const board = focusBoard();
    const panRight = screen.getByRole('button', { name: 'Pan right' });

    for (let pans = 0; pans < 3; pans++) fireEvent.click(panRight);
    expect(board).toHaveAccessibleDescription(/Cursor at \(10, 0\), empty cell\./);
    fireEvent.keyDown(board, { key: 'Enter' });

    expect(screen.getByRole('status')).toHaveTextContent('Cursor at (10, 0), live cell.');
  });

  test('opens the insert menu at the cursor once for Shift+F10', () => {
    const onInsert = vi.fn();
    render(<Board tool="pencil" onInsert={onInsert} />);
    const board = focusBoard();

    fireEvent.keyDown(board, { key: 'ArrowLeft' });
    fireEvent.keyDown(board, { key: 'F10', shiftKey: true });
    fireEvent.contextMenu(board);

    expect(onInsert).toHaveBeenCalledExactlyOnceWith('-1,0');
  });

  test('selects cells with Enter and the arrow keys', () => {
    const onSelectionStart = vi.fn();
    const onSelectionChange = vi.fn();
    const onSelectionEnd = vi.fn();
    render(
      <Board
        tool="selection"
        onSelectionStart={onSelectionStart}
        onSelectionChange={onSelectionChange}
        onSelectionEnd={onSelectionEnd}
      />,
    );
    const board = focusBoard();

    fireEvent.keyDown(board, { key: 'Enter' });
    fireEvent.keyDown(board, { key: 'ArrowRight' });
    fireEvent.keyDown(board, { key: 'Escape' });

    expect(onSelectionStart).toHaveBeenCalledExactlyOnceWith('0,0');
    expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith('1,0');
    expect(onSelectionEnd).toHaveBeenCalledOnce();
  });

  test('ends a keyboard selection when edit mode ends', () => {
    const handlers = { onSelectionStart: vi.fn(), onSelectionEnd: vi.fn() };
    const { rerender } = render(<Board tool="selection" {...handlers} />);
    const board = focusBoard();

    fireEvent.keyDown(board, { key: 'Enter' });
    rerender(<Board tool="selection" isEditMode={false} {...handlers} />);
    expect(handlers.onSelectionEnd).toHaveBeenCalledOnce();
    rerender(<Board tool="selection" {...handlers} />);
    fireEvent.keyDown(board, { key: 'Enter' });

    expect(handlers.onSelectionStart).toHaveBeenCalledTimes(2);
    expect(handlers.onSelectionEnd).toHaveBeenCalledOnce();
  });
});
