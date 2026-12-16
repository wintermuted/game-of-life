import { useCallback, useMemo, useRef, useState } from 'react';
import {
  EditorHistory,
  PixelDocument,
  beginStroke,
  canRedo,
  canUndo,
  commitDocument,
  createHistory,
  endStroke,
  normalizeName,
  paintStroke,
  redo,
  undo,
  withIdentity,
} from '../domain';
import { PixelPoint } from './PixelCanvas';

export type PixelTool = 'pencil' | 'eraser';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 32;
export const DEFAULT_COLOR = '#1f6feb';

export function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value)));
}

export function defaultZoomFor(document: PixelDocument): number {
  return clampZoom(Math.floor(512 / Math.max(document.width, document.height)));
}

export interface PixelEditor {
  document: PixelDocument;
  savedDocument: PixelDocument | null;
  dirty: boolean;
  tool: PixelTool;
  color: string;
  zoom: number;
  cursor: PixelPoint;
  canUndo: boolean;
  canRedo: boolean;
  setTool: (tool: PixelTool) => void;
  setColor: (color: string) => void;
  setZoom: (zoom: number) => void;
  setCursor: (point: PixelPoint) => void;
  moveCursor: (dx: number, dy: number) => void;
  startStroke: () => void;
  paint: (points: PixelPoint[]) => void;
  finishStroke: () => void;
  applyAtCursor: () => void;
  undo: () => void;
  redo: () => void;
  rename: (name: string) => boolean;
  load: (document: PixelDocument, options: { saved: boolean }) => void;
  markSaved: (document: PixelDocument) => void;
}

export default function usePixelEditor(
  initial: PixelDocument,
  initialSaved: PixelDocument | null,
): PixelEditor {
  const [history, setHistory] = useState<EditorHistory>(() => createHistory(initial));
  const [savedDocument, setSavedDocument] = useState<PixelDocument | null>(initialSaved);
  const [tool, setTool] = useState<PixelTool>('pencil');
  const [color, setColorState] = useState(DEFAULT_COLOR);
  const [zoom, setZoomState] = useState(() => defaultZoomFor(initial));
  const [cursor, setCursorState] = useState<PixelPoint>({ x: 0, y: 0 });
  const strokeColorRef = useRef<string | null>(DEFAULT_COLOR);
  const document = history.present;

  const startStroke = useCallback(() => {
    strokeColorRef.current = tool === 'eraser' ? null : color;
    setHistory((current) => beginStroke(current));
  }, [tool, color]);

  const paint = useCallback((points: PixelPoint[]) => {
    const strokeColor = strokeColorRef.current;
    setHistory((current) =>
      paintStroke(
        current,
        points.map((point) => ({ ...point, color: strokeColor })),
      ),
    );
  }, []);

  const finishStroke = useCallback(() => setHistory((current) => endStroke(current)), []);

  const setCursor = useCallback(
    (point: PixelPoint) =>
      setCursorState({
        x: Math.min(document.width - 1, Math.max(0, point.x)),
        y: Math.min(document.height - 1, Math.max(0, point.y)),
      }),
    [document.width, document.height],
  );

  const moveCursor = useCallback(
    (dx: number, dy: number) =>
      setCursorState((current) => ({
        x: Math.min(document.width - 1, Math.max(0, current.x + dx)),
        y: Math.min(document.height - 1, Math.max(0, current.y + dy)),
      })),
    [document.width, document.height],
  );

  const applyAtCursor = useCallback(() => {
    const strokeColor = tool === 'eraser' ? null : color;
    setHistory((current) =>
      endStroke(paintStroke(beginStroke(current), [{ ...cursor, color: strokeColor }])),
    );
  }, [tool, color, cursor]);

  const load = useCallback((next: PixelDocument, { saved }: { saved: boolean }) => {
    setHistory(createHistory(next));
    setSavedDocument(saved ? next : null);
    setZoomState(defaultZoomFor(next));
    setCursorState({ x: 0, y: 0 });
  }, []);

  const rename = useCallback(
    (name: string): boolean => {
      const normalized = normalizeName(name);
      if (normalized === document.name) return true;
      try {
        const renamed = withIdentity(document, document.id, normalized);
        setHistory((current) => commitDocument(current, renamed));
        return true;
      } catch {
        return false;
      }
    },
    [document],
  );

  return useMemo(
    () => ({
      document,
      savedDocument,
      dirty: document !== savedDocument,
      tool,
      color,
      zoom,
      cursor,
      canUndo: canUndo(history),
      canRedo: canRedo(history),
      setTool,
      setColor: (next: string) => setColorState(next.toLowerCase()),
      setZoom: (next: number) => setZoomState(clampZoom(next)),
      setCursor,
      moveCursor,
      startStroke,
      paint,
      finishStroke,
      applyAtCursor,
      undo: () => setHistory((current) => undo(current)),
      redo: () => setHistory((current) => redo(current)),
      rename,
      load,
      markSaved: setSavedDocument,
    }),
    [
      document,
      savedDocument,
      tool,
      color,
      zoom,
      cursor,
      history,
      setCursor,
      moveCursor,
      startStroke,
      paint,
      finishStroke,
      applyAtCursor,
      rename,
      load,
    ],
  );
}
