import { useCallback, useEffect, useState } from 'react';
import { PixelFrame } from '../domain';

/** The state and controls of an animation preview from {@link usePlayback}. */
export interface Playback {
  /** Whether the preview is playing. */
  playing: boolean;
  /** The index of the frame to show, 0-based. Follows the start frame while stopped. */
  frame: number;
  /** Starts or pauses the preview. Playback stops on its own with fewer than two frames. */
  toggle: () => void;
  /** Stops the preview, returning to the start frame. */
  stop: () => void;
}

/**
 * Returns a preview that steps through frames using each frame's delay (at least 20 ms).
 * Preview-only: it loops forever and never changes the artwork or the editor's active frame.
 *
 * @param frames - The frames to play.
 * @param start - The index of the frame shown while stopped, 0-based.
 */
export default function usePlayback(frames: readonly PixelFrame[], start: number): Playback {
  const [playing, setPlaying] = useState(false);
  const [frame, setFrame] = useState(start);
  const count = frames.length;
  const stop = useCallback(() => setPlaying(false), []);

  useEffect(() => {
    if (count < 2) setPlaying(false);
    if (!playing) setFrame(Math.min(start, count - 1));
  }, [playing, start, count]);

  useEffect(() => {
    if (!playing || count < 2) return;
    const current = Math.min(frame, count - 1);
    const timer = setTimeout(
      () => setFrame((current + 1) % count),
      Math.max(20, frames[current].delayMs),
    );
    return () => clearTimeout(timer);
  }, [playing, frame, count, frames]);

  return {
    playing,
    frame: Math.max(0, Math.min(frame, count - 1)),
    toggle: () => setPlaying((value) => !value),
    stop,
  };
}
