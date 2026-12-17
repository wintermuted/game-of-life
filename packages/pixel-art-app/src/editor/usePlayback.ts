import { useEffect, useState } from 'react';
import { PixelDocument } from '../domain';

export interface Playback {
  playing: boolean;
  frame: number;
  toggle: () => void;
  stop: () => void;
}

// Steps through the frames using each frame's delay. Preview-only: it loops forever and
// never changes the artwork or the editor's active frame.
export default function usePlayback(document: PixelDocument, start: number): Playback {
  const [playing, setPlaying] = useState(false);
  const [frame, setFrame] = useState(start);
  const count = document.frames.length;

  useEffect(() => {
    if (count < 2) setPlaying(false);
    if (!playing) setFrame(Math.min(start, count - 1));
  }, [playing, start, count]);

  useEffect(() => {
    if (!playing || count < 2) return;
    const current = Math.min(frame, count - 1);
    const timer = setTimeout(
      () => setFrame((current + 1) % count),
      Math.max(20, document.frames[current].delayMs),
    );
    return () => clearTimeout(timer);
  }, [playing, frame, count, document]);

  return {
    playing,
    frame: Math.min(frame, count - 1),
    toggle: () => setPlaying((value) => !value),
    stop: () => setPlaying(false),
  };
}
