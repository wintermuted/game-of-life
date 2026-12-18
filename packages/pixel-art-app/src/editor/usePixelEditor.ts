import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EditorHistory,
  PixelDocument,
  PixelImage,
  beginStroke,
  canAddFrame,
  changedFrame,
  deleteFrame as removeFrame,
  duplicateFrame as copyFrame,
  frameImage,
  insertBlankFrame,
  moveFrame as shiftFrame,
  setFrameDelay as retimeFrame,
  setPlays as replay,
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
import { SheetAnimation, readSheetMetadata } from '../domain/spritesheet';
import { PixelPoint } from './PixelCanvas';

export type PixelTool = 'pencil' | 'eraser';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 32;
export const DEFAULT_COLOR = '#1f6feb';

export function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value)));
}

export function defaultZoomFor(document: PixelDocument): number {
  return clampZoom(
    Math.floor((document.sheet ? 256 : 512) / Math.max(document.width, document.height)),
  );
}

export interface PixelEditor {
  document: PixelDocument;
  frameIndex: number;
  // The active frame, and the previous one when onion skin is on.
  image: PixelImage;
  onionImage: PixelImage | null;
  onionSkin: boolean;
  canAddFrame: boolean;
  selectFrame: (index: number) => void;
  addFrame: () => void;
  duplicateFrame: () => void;
  deleteFrame: () => void;
  moveFrame: (offset: number) => void;
  setFrameDelay: (delayMs: number) => void;
  setPlays: (plays: number) => void;
  setOnionSkin: (on: boolean) => void;
  savedDocument: PixelDocument | null;
  dirty: boolean;
  tool: PixelTool;
  color: string;
  zoom: number;
  maxZoom: number;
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
  setSheetAnimations: (animations: readonly SheetAnimation[]) => void;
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
  const [selectedFrame, setSelectedFrame] = useState(0);
  const [onionSkin, setOnionSkin] = useState(false);
  const document = history.present;
  const maxZoom = document.sheet
    ? Math.min(MAX_ZOOM, Math.floor(2048 / Math.max(document.width, document.height)))
    : MAX_ZOOM;
  const frameIndex = Math.min(selectedFrame, document.frames.length - 1);
  const frameRef = useRef(frameIndex);
  frameRef.current = frameIndex;
  const historyRef = useRef(history);
  historyRef.current = history;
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
          frameRef.current,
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
      endStroke(
        paintStroke(beginStroke(current), frameRef.current, [{ ...cursor, color: strokeColor }]),
      ),
    );
  }, [tool, color, cursor, mutate]);

  const load = useCallback((next: PixelDocument, { saved }: { saved: boolean }) => {
    setHistory(createHistory(next));
    setSavedDocument(saved ? next : null);
    setZoomState(defaultZoomFor(next));
    setCursorState({ x: 0, y: 0 });
    setSelectedFrame(0);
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

  const setSheetAnimations = useCallback(
    (animations: readonly SheetAnimation[]): void => {
      const current = historyRef.current.present;
      if (pausedRef.current || !current.sheet)
        throw new Error('This spritesheet cannot be changed right now.');
      const sheet = readSheetMetadata(
        { grid: current.sheet.grid, animations },
        current.width,
        current.height,
      );
      mutate((history) => commitDocument(history, { ...history.present, sheet }));
    },
    [mutate],
  );

  // Frame edits go through history like strokes; an impossible edit leaves it unchanged.
  const editFrames = useCallback(
    (edit: (current: PixelDocument, frame: number) => PixelDocument, select?: number) => {
      const frame = frameRef.current;
      if (pausedRef.current) return;
      try {
        edit(historyRef.current.present, frame);
      } catch {
        return;
      }
      mutate((current) => {
        try {
          return commitDocument(current, edit(current.present, frame));
        } catch {
          return current;
        }
      });
      if (select !== undefined) setSelectedFrame(Math.max(0, select));
    },
    [mutate],
  );

  // Undo and redo jump to the frame they changed so the edit is visible.
  const travel = useCallback(
    (step: (current: EditorHistory) => EditorHistory) => {
      const before = historyRef.current.present;
      const after = step(endStroke(historyRef.current)).present;
      const changed = changedFrame(before, after);
      mutate(step);
      if (changed !== null) setSelectedFrame(changed);
    },
    [mutate],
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
      frameIndex,
      image: frameImage(document, frameIndex),
      onionImage: onionSkin && frameIndex > 0 ? frameImage(document, frameIndex - 1) : null,
      onionSkin,
      canAddFrame: canAddFrame(document),
      selectFrame: (index: number) =>
        setSelectedFrame(Math.min(document.frames.length - 1, Math.max(0, index))),
      addFrame: () => editFrames(insertBlankFrame, frameIndex + 1),
      duplicateFrame: () => editFrames(copyFrame, frameIndex + 1),
      deleteFrame: () => editFrames(removeFrame, frameIndex - 1 < 0 ? 0 : frameIndex - 1),
      moveFrame: (offset: number) =>
        editFrames(
          (current, frame) => shiftFrame(current, frame, frame + offset),
          Math.min(document.frames.length - 1, Math.max(0, frameIndex + offset)),
        ),
      setFrameDelay: (delayMs: number) =>
        editFrames((current, frame) => retimeFrame(current, frame, delayMs)),
      setPlays: (plays: number) => editFrames((current) => replay(current, plays)),
      setOnionSkin,
      savedDocument,
      dirty: document !== savedDocument,
      tool,
      color,
      zoom,
      maxZoom,
      cursor,
      canUndo: canUndo(history),
      canRedo: canRedo(history),
      setTool,
      setColor: (next: string) => setColorState(next.toLowerCase()),
      setZoom: (next: number) => setZoomState(Math.min(maxZoom, clampZoom(next))),
      setCursor,
      moveCursor,
      startStroke,
      paint,
      finishStroke,
      applyAtCursor,
      undo: () => travel(undo),
      redo: () => travel(redo),
      rename,
      setSheetAnimations,
      load,
      markSaved: setSavedDocument,
      pause,
      resume,
    }),
    [
      document,
      frameIndex,
      onionSkin,
      editFrames,
      travel,
      savedDocument,
      tool,
      color,
      zoom,
      maxZoom,
      cursor,
      history,
      setCursor,
      moveCursor,
      startStroke,
      paint,
      finishStroke,
      applyAtCursor,
      rename,
      setSheetAnimations,
      load,
      pause,
      resume,
    ],
  );
}
