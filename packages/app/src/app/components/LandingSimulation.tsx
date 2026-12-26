import { useEffect, useRef, useState } from 'react';
import { Game, LifeGrid } from '@game-of-life/core';
import { CanvasGrid } from '@game-of-life/ui-grid';

const CELL_SIZE = 10;
const STEP_MS = 120;

/** Props for {@link LandingSimulation}. */
interface Props {
  /** The starting cells. A new grid restarts the simulation from it. */
  initialGrid: LifeGrid;
  /** Whether the board holds still on its current generation. */
  isPaused: boolean;
}

/**
 * Shows a decorative, non-interactive simulation that advances one generation
 * every 120 milliseconds unless it's paused.
 */
function LandingSimulation({ initialGrid, isPaused }: Props) {
  const gameRef = useRef<Game | null>(null);
  const [grid, setGrid] = useState<LifeGrid>({});

  useEffect(() => {
    gameRef.current = new Game(initialGrid);
    setGrid(gameRef.current.getStatus());
  }, [initialGrid]);

  useEffect(() => {
    if (isPaused) return;

    const id = window.setInterval(() => {
      const game = gameRef.current;
      if (!game) return;

      setGrid(game.next());
    }, STEP_MS);

    return () => {
      window.clearInterval(id);
    };
  }, [isPaused]);

  return (
    <div className="landing-sim-canvas-wrap" aria-hidden="true">
      <CanvasGrid
        grid={grid}
        gridSize={100}
        cellSize={CELL_SIZE}
        onHoverCoordinateChange={() => {}}
        isDecorative
      />
    </div>
  );
}

export default LandingSimulation;
