import { useEffect, useEffectEvent } from 'react';
import { shortcutBracket, shortcutLetter } from '@game-of-life/ui';
import {
  rotateStampRotationClockwise,
  rotateStampRotationCounterClockwise,
} from '@game-of-life/util';
import { isInteractiveKeyboardTarget, clampGenerationSpeed } from './playgroundKeyboard';
import type { PlaygroundBoardState } from './usePlaygroundBoard';
import type { SimulationPlayback } from './useSimulationPlayback';
import type { BoardEditing } from './useBoardEditing';
import type { StampEditing } from './useStampEditing';
import type { BoardTransitions } from './useBoardTransitions';
import type { BoardNotifications } from './useBoardNotifications';

/**
 * Adds the playground's keyboard shortcuts to the window while mounted.
 *
 * - Space: run or pause, or leave edit mode.
 * - M: switch between play and edit mode.
 * - `+`, `x` / `-`, `z`: speed up or slow down.
 * - `]`, `R` / `[`: rotate the stamp clockwise or counterclockwise, with
 *   the stamp tool in edit mode.
 *
 * Repeated keys and keys typed in form controls are ignored. Letters and brackets match by key
 * position on layouts that type other characters there, such as Russian, through
 * {@link shortcutLetter} and {@link shortcutBracket}.
 */
export function usePlaygroundShortcuts(input: {
  board: Pick<PlaygroundBoardState, 'isEditMode'>;
  playback: Pick<SimulationPlayback, 'generationSpeed' | 'toggleGame' | 'updateGenerationSpeed'>;
  editing: Pick<BoardEditing, 'activeEditTool'>;
  stamp: Pick<
    StampEditing,
    | 'stampPattern'
    | 'stampRotation'
    | 'setRotateStampKeyPressToken'
    | 'rotateStampPattern'
    | 'rotateStampPatternCounterClockwise'
  >;
  transitions: Pick<BoardTransitions, 'enterPlayMode' | 'enterEditMode'>;
  notifications: Pick<BoardNotifications, 'notify'>;
}): void {
  const { isEditMode } = input.board;
  const { generationSpeed, toggleGame, updateGenerationSpeed } = input.playback;
  const { activeEditTool } = input.editing;
  const {
    stampPattern,
    stampRotation,
    setRotateStampKeyPressToken,
    rotateStampPattern,
    rotateStampPatternCounterClockwise,
  } = input.stamp;
  const { enterPlayMode, enterEditMode } = input.transitions;
  const { notify } = input.notifications;
  const handleKeyboardShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat) return;
    if (isInteractiveKeyboardTarget(event.target)) return;

    if (event.code === 'Space') {
      event.preventDefault();
      if (isEditMode) {
        enterPlayMode();
        return;
      }

      toggleGame();
      return;
    }

    const letter = shortcutLetter(event);
    if (letter === 'm') {
      event.preventDefault();
      if (isEditMode) {
        enterPlayMode();
      } else {
        enterEditMode();
      }
      return;
    }

    const isIncreaseKey =
      event.code === 'NumpadAdd' || (event.code === 'Equal' && event.shiftKey) || letter === 'x';
    const isDecreaseKey =
      event.code === 'Minus' || event.code === 'NumpadSubtract' || letter === 'z';

    if (isEditMode && activeEditTool === 'stamp' && stampPattern) {
      const bracket = shortcutBracket(event);
      if (bracket === ']') {
        event.preventDefault();
        rotateStampPattern();
        setRotateStampKeyPressToken((previous) => previous + 1);
        notify({
          key: 'messages.stampRotationUpdated',
          values: { degrees: rotateStampRotationClockwise(stampRotation) },
        });
        return;
      }

      if (bracket === '[') {
        event.preventDefault();
        rotateStampPatternCounterClockwise();
        setRotateStampKeyPressToken((previous) => previous + 1);
        notify({
          key: 'messages.stampRotationUpdated',
          values: { degrees: rotateStampRotationCounterClockwise(stampRotation) },
        });
        return;
      }

      if (letter === 'r') {
        event.preventDefault();
        rotateStampPattern();
        setRotateStampKeyPressToken((previous) => previous + 1);
        notify({
          key: 'messages.stampRotationUpdated',
          values: { degrees: rotateStampRotationClockwise(stampRotation) },
        });
        return;
      }
    }

    if (!isIncreaseKey && !isDecreaseKey) return;

    event.preventDefault();
    if (isEditMode) {
      notify({ key: 'messages.enterPlayModeToRun' });
      return;
    }

    const nextSpeed = clampGenerationSpeed(generationSpeed + (isIncreaseKey ? 1 : -1));
    if (nextSpeed === generationSpeed) return;

    updateGenerationSpeed(nextSpeed);
    notify({ key: 'messages.generationSpeedChanged', values: { level: nextSpeed } });
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      handleKeyboardShortcut(event);
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
}
