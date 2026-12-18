import { useCallback, useEffect, useState } from 'react';
import { PixelFrame } from '../domain';

export interface Playback {
  playing: boolean;
  frame: number;
  toggle: () => void;
  stop: () => void;
}

// Steps through the frames using each frame's delay. Preview-only: it loops forever and
// never changes the artwork or the editor's active frame.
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
