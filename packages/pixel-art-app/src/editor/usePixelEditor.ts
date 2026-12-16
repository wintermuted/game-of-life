import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  // Blocks new edits while another writer commits, and reports whether this editor has
  // unsaved or in-flight edits (including ones not yet rendered).
  pause: () => { dirty: boolean };
  resume: () => void;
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
  const pausedRef = useRef(false);
  const strokeActiveRef = useRef(false);
  const pendingRef = useRef(false);
  const dirtyRef = useRef(document !== savedDocument);
  dirtyRef.current = document !== savedDocument;
  useEffect(() => {
    pendingRef.current = false;
  });

  // Every document mutation goes through here so a pause can refuse it.
  const mutate = useCallback((update: (current: EditorHistory) => EditorHistory): void => {
    if (pausedRef.current) return;
    pendingRef.current = true;
    setHistory(update);
  }, []);

  const startStroke = useCallback(() => {
    if (pausedRef.current) return;
    strokeColorRef.current = tool === 'eraser' ? null : color;
    strokeActiveRef.current = true;
    mutate((current) => beginStroke(current));
  }, [tool, color, mutate]);

  const paint = useCallback(
    (points: PixelPoint[]) => {
      if (!strokeActiveRef.current) return;
      const strokeColor = strokeColorRef.current;
      mutate((current) =>
        paintStroke(
          current,
          points.map((point) => ({ ...point, color: strokeColor })),
        ),
      );
    },
    [mutate],
  );

  const finishStroke = useCallback(() => {
    if (!strokeActiveRef.current) return;
    strokeActiveRef.current = false;
    pendingRef.current = true;
    setHistory((current) => endStroke(current));
  }, []);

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
    mutate((current) =>
      endStroke(paintStroke(beginStroke(current), [{ ...cursor, color: strokeColor }])),
    );
  }, [tool, color, cursor, mutate]);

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
        if (pausedRef.current) return false;
        mutate((current) => commitDocument(current, renamed));
        return true;
      } catch {
        return false;
      }
    },
    [document, mutate],
  );

  const pause = useCallback(() => {
    pausedRef.current = true;
    return { dirty: dirtyRef.current || strokeActiveRef.current || pendingRef.current };
  }, []);

  const resume = useCallback(() => {
    pausedRef.current = false;
  }, []);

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
      undo: () => mutate((current) => undo(current)),
      redo: () => mutate((current) => redo(current)),
      rename,
      load,
      markSaved: setSavedDocument,
      pause,
      resume,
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
      mutate,
      pause,
      resume,
    ],
  );
}
