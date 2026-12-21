import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { frameImage } from '../domain';
import PixelCanvas, { PixelDrag, PixelPoint } from './PixelCanvas';
import { PixelEditor } from './usePixelEditor';
import { Playback } from './usePlayback';
import { ViewSettings } from './view';

/** Props for {@link CanvasViewport}. */
interface Props {
  /** The editor whose current frame, cursor, zoom and tool the viewport shows and changes. */
  editor: PixelEditor;
  /** Whether the app uses the dark theme, which changes the canvas backdrop and cursor colors. */
  isDark: boolean;
  /** The grid and background display settings. */
  view: ViewSettings;
  /**
   * The animation preview. While it plays, the viewport shows the playing frame without onion
   * skin, and a key press or pointer down stops it. Leave it out when there is no preview.
   */
  playback?: Playback;
  /** Content drawn over the canvas, such as the spritesheet grid. Defaults to nothing. */
  overlay?: React.ReactNode;
  /**
   * Called with a pixel when the user clicks it or presses Space or Enter on it. When set, these
   * select a pixel instead of painting with the current tool.
   */
  onPickPixel?: (point: PixelPoint) => void;
  /**
   * Called while the user drags across pixels when `onPickPixel` is set. Without `onPickPixel`,
   * dragging paints and this is never called.
   */
  onDragPixels?: PixelDrag;
}

const FAST_STEP = 8;

/**
 * Shows the editor's pixel canvas in a scrollable, focusable viewport, and lets the user move the
 * cursor, paint, switch between pencil and eraser, and zoom with the keyboard.
 */
export default function CanvasViewport({
  editor,
  isDark,
  view,
  playback,
  overlay,
  onPickPixel,
  onDragPixels,
}: Props): React.JSX.Element {
  const { t } = useTranslation();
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
  const action = onPickPixel
    ? t('canvas.actionPick')
    : editor.tool === 'pencil'
      ? t('canvas.actionPaintPencil')
      : t('canvas.actionPaintEraser');
  const subject = editor.document.sheet ? t('canvas.spritesheet') : t('canvas.pixel');

  return (
    <div
      ref={viewportRef}
      className="pixel-viewport"
      tabIndex={0}
      role="application"
      aria-label={t('canvas.description', {
        subject,
        width: editor.document.width,
        height: editor.document.height,
        action,
      })}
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
