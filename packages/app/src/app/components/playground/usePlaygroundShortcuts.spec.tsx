import { fireEvent, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { usePlaygroundShortcuts } from './usePlaygroundShortcuts';

type ShortcutInput = Parameters<typeof usePlaygroundShortcuts>[0];

/** Mounts the shortcuts on a board at speed 5, with a stamp selected in edit mode. */
function mountShortcuts(isEditMode: boolean): ShortcutInput {
  const input: ShortcutInput = {
    board: { isEditMode },
    playback: { generationSpeed: 5, toggleGame: vi.fn(), updateGenerationSpeed: vi.fn() },
    editing: { activeEditTool: 'stamp' },
    stamp: {
      stampPattern: { '0,0': '#ff0000' },
      stampRotation: 0,
      setRotateStampKeyPressToken: vi.fn(),
      rotateStampPattern: vi.fn(),
      rotateStampPatternCounterClockwise: vi.fn(),
    },
    transitions: { enterPlayMode: vi.fn(), enterEditMode: vi.fn() },
    notifications: { notify: vi.fn() },
  };
  renderHook(() => usePlaygroundShortcuts(input));
  return input;
}

// The keys a US layout labels M, X, Z and R type these on other layouts.
describe.each([
  ['Russian', { m: 'ь', x: 'ч', z: 'я', r: 'к' }],
  ['Greek', { m: 'μ', x: 'χ', z: 'ζ', r: 'ρ' }],
])('playground letter shortcuts on a %s layout', (_layout, keys) => {
  const press = (letter: keyof typeof keys): void => {
    fireEvent.keyDown(window, { key: keys[letter], code: `Key${letter.toUpperCase()}` });
  };

  test('M switches to edit mode, and X and Z change the speed', () => {
    const { transitions, playback } = mountShortcuts(false);

    press('m');
    expect(transitions.enterEditMode).toHaveBeenCalledOnce();
    press('x');
    press('z');
    expect(vi.mocked(playback.updateGenerationSpeed).mock.calls).toStrictEqual([[6], [4]]);
  });

  test('R rotates the stamp, and M switches back to play mode', () => {
    const { stamp, transitions } = mountShortcuts(true);

    press('r');
    expect(stamp.rotateStampPattern).toHaveBeenCalledOnce();
    press('m');
    expect(transitions.enterPlayMode).toHaveBeenCalledOnce();
  });
});

describe('stamp rotation shortcuts on a Russian layout', () => {
  test('the keys a US layout labels ] and [ rotate the stamp both ways', () => {
    const { stamp, notifications } = mountShortcuts(true);

    // Russian types ъ and х on those keys.
    fireEvent.keyDown(window, { key: 'ъ', code: 'BracketRight' });
    expect(stamp.rotateStampPattern).toHaveBeenCalledOnce();
    fireEvent.keyDown(window, { key: 'х', code: 'BracketLeft' });
    expect(stamp.rotateStampPatternCounterClockwise).toHaveBeenCalledOnce();
    expect(vi.mocked(stamp.setRotateStampKeyPressToken)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(notifications.notify).mock.calls).toStrictEqual([
      [{ key: 'messages.stampRotationUpdated', values: { degrees: 90 } }],
      [{ key: 'messages.stampRotationUpdated', values: { degrees: 270 } }],
    ]);
  });
});
