import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import type { LifeGrid } from '@game-of-life/core';
import Landing from './Landing';
import { LANDING_SHOWCASE_PATTERNS } from './landingShowcaseGrid';

const board = vi.hoisted(() => ({ grid: null as LifeGrid | null }));
vi.mock('@game-of-life/ui-grid', () => ({
  CanvasGrid: ({ grid }: { grid: LifeGrid }) => {
    board.grid = grid;
    return null;
  },
}));

const total = LANDING_SHOWCASE_PATTERNS.length;

function mockReducedMotion(initial: boolean): (matches: boolean) => void {
  let matches = initial;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    get matches() {
      return matches;
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  return (next) => {
    matches = next;
    act(() => listeners.forEach((listener) => listener()));
  };
}

function advance(ms: number): LifeGrid | null {
  act(() => vi.advanceTimersByTime(ms));
  return board.grid;
}

describe('Landing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    board.grid = null;
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('pauses the board and the showcase rotation until the reader plays them again', () => {
    mockReducedMotion(false);
    render(<Landing />, { wrapper: MemoryRouter });
    const start = board.grid;
    expect(advance(120)).not.toStrictEqual(start);

    fireEvent.click(screen.getByRole('button', { name: 'Pause animation' }));
    const paused = board.grid;
    expect(advance(60_000)).toStrictEqual(paused);
    expect(screen.getByText(`1 / ${total}`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Play animation' }));
    expect(advance(120)).not.toStrictEqual(paused);
    advance(30_000);
    expect(screen.getByText(`2 / ${total}`)).toBeInTheDocument();
  });

  test('shows the first generation and holds still when the reader asks to reduce motion', () => {
    mockReducedMotion(true);
    render(<Landing />, { wrapper: MemoryRouter });
    expect(board.grid).toStrictEqual(LANDING_SHOWCASE_PATTERNS[0].grid);
    expect(advance(60_000)).toStrictEqual(LANDING_SHOWCASE_PATTERNS[0].grid);
    expect(screen.getByText(`1 / ${total}`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show next pattern' }));
    expect(advance(60_000)).toStrictEqual(LANDING_SHOWCASE_PATTERNS[1].grid);

    fireEvent.click(screen.getByRole('button', { name: 'Play animation' }));
    expect(advance(120)).not.toStrictEqual(LANDING_SHOWCASE_PATTERNS[1].grid);
  });

  test('pauses when the reader turns on reduced motion while the page is open', () => {
    const setReducedMotion = mockReducedMotion(false);
    render(<Landing />, { wrapper: MemoryRouter });
    advance(120);

    setReducedMotion(true);
    const paused = board.grid;
    expect(advance(60_000)).toStrictEqual(paused);
    expect(screen.getByRole('button', { name: 'Play animation' })).toBeInTheDocument();
  });

  test('announces the next pattern only when the reader asks for it', () => {
    mockReducedMotion(false);
    render(<Landing />, { wrapper: MemoryRouter });
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    expect(screen.getByRole('heading', { level: 2 }).closest('[aria-live]')).toBeNull();

    advance(30_000);
    expect(screen.getByText(`2 / ${total}`)).toBeInTheDocument();
    expect(status).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole('button', { name: 'Show next pattern' }));
    expect(status).toHaveTextContent(LANDING_SHOWCASE_PATTERNS[2].name);

    advance(30_000);
    expect(screen.getByText(`4 / ${total}`)).toBeInTheDocument();
    expect(status).toBeEmptyDOMElement();
  });
});
