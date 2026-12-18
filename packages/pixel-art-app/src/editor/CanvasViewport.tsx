import { useEffect, useRef } from 'react';
import { frameImage } from '../domain';
import PixelCanvas, { PixelDrag, PixelPoint } from './PixelCanvas';
import { PixelEditor } from './usePixelEditor';
import { Playback } from './usePlayback';
import { ViewSettings } from './view';

interface Props {
  editor: PixelEditor;
  isDark: boolean;
  view: ViewSettings;
  playback?: Playback;
  overlay?: React.ReactNode;
  onPickPixel?: (point: PixelPoint) => void;
  onDragPixels?: PixelDrag;
}

const FAST_STEP = 8;

export default function CanvasViewport({
  editor,
  isDark,
  view,
  playback,
  overlay,
  onPickPixel,
  onDragPixels,
}: Props): React.JSX.Element {
  const viewportRef = useRef<HTMLDivElement>(null);
  const { cursor, zoom } = editor;

  // Keep the keyboard cursor visible by scrolling in whole-pixel increments.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const left = cursor.x * zoom;
    const top = cursor.y * zoom;
    if (left < viewport.scrollLeft) viewport.scrollLeft = left;
    else if (left + zoom > viewport.scrollLeft + viewport.clientWidth)
      viewport.scrollLeft = left + zoom - viewport.clientWidth;
    if (top < viewport.scrollTop) viewport.scrollTop = top;
    else if (top + zoom > viewport.scrollTop + viewport.clientHeight)
      viewport.scrollTop = top + zoom - viewport.clientHeight;
  }, [cursor, zoom]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    playback?.stop();
    const step = event.shiftKey ? FAST_STEP : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (move) {
      editor.moveCursor(...move);
    } else if (event.key === ' ' || event.key === 'Enter') {
      if (onPickPixel) onPickPixel(cursor);
      else editor.applyAtCursor();
    } else if (event.key === 'b' || event.key === 'p') {
      editor.setTool('pencil');
    } else if (event.key === 'e') {
      editor.setTool('eraser');
    } else if (event.key === '+' || event.key === '=') {
      editor.setZoom(zoom + 1);
    } else if (event.key === '-' || event.key === '_') {
      editor.setZoom(zoom - 1);
    } else {
      return;
    }
    event.preventDefault();
  };

  const canvas = (
    <PixelCanvas
      image={playback?.playing ? frameImage(editor.document, playback.frame) : editor.image}
      onion={playback?.playing ? null : editor.onionImage}
      zoom={zoom}
      cursor={cursor}
      isDark={isDark}
      view={view}
      onStrokeStart={editor.startStroke}
      onStrokePaint={editor.paint}
      onStrokeEnd={editor.finishStroke}
      onCursorChange={editor.setCursor}
      onPickPixel={onPickPixel}
      onDragPixels={onDragPixels}
    />
  );
  const action = onPickPixel ? 'selects a cell' : `paints with the ${editor.tool}`;
  const subject = editor.document.sheet ? 'Spritesheet canvas' : 'Pixel canvas';

  return (
    <div
      ref={viewportRef}
      className="pixel-viewport"
      tabIndex={0}
      role="application"
      aria-label={`${subject}, ${editor.document.width} by ${editor.document.height}. Arrow keys move the cursor, Space ${action}.`}
      aria-describedby="keyboard-help"
      onKeyDown={handleKeyDown}
      // Drawing ends the preview so strokes land on the frame being shown.
      onPointerDownCapture={playback?.stop}
      data-testid="pixel-viewport"
    >
      {overlay ? (
        <div className="sheet-edit-canvas">
          {canvas}
          {overlay}
        </div>
      ) : (
        canvas
      )}
    </div>
  );
}
