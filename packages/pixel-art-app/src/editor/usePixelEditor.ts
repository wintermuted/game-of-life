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
import { PixelArtError } from '../i18n/PixelArtError';
import { PixelPoint } from './PixelCanvas';

/** The drawing tool: `pencil` paints the current color, `eraser` makes pixels transparent. */
export type PixelTool = 'pencil' | 'eraser';

/** The smallest zoom, in screen pixels per artwork pixel. */
export const MIN_ZOOM = 1;
/** The largest zoom, in screen pixels per artwork pixel. Spritesheets may cap it lower. */
export const MAX_ZOOM = 32;
/** The drawing color a new editor starts with, as lowercase `#rrggbb`. */
export const DEFAULT_COLOR = '#1f6feb';

/** Rounds a zoom to a whole number from {@link MIN_ZOOM} to {@link MAX_ZOOM}. */
export function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value)));
}

/**
 * Returns the zoom that fits a document's longer side in about 512 screen pixels, or 256 for a
 * spritesheet, limited by {@link clampZoom}.
 */
export function defaultZoomFor(document: PixelDocument): number {
  return clampZoom(
    Math.floor((document.sheet ? 256 : 512) / Math.max(document.width, document.height)),
  );
}

/**
 * The state and actions of a pixel art editor, from {@link usePixelEditor}. Document edits go
 * through undo history and are refused while the editor is paused.
 */
export interface PixelEditor {
  /** The document being edited, including unsaved changes. */
  document: PixelDocument;
  /** The index of the active frame, 0-based. */
  frameIndex: number;
  /** The active frame's image. */
  image: PixelImage;
  /** The previous frame's image when onion skin is on and there is one, otherwise `null`. */
  onionImage: PixelImage | null;
  /** Whether onion skin is on. */
  onionSkin: boolean;
  /** Whether another frame can be added; never for spritesheets or at the frame or size limit. */
  canAddFrame: boolean;
  /** Makes a frame active, clamping the index to the existing frames. */
  selectFrame: (index: number) => void;
  /** Inserts a blank frame after the active one and selects it. */
  addFrame: () => void;
  /** Inserts a copy of the active frame after it and selects the copy. */
  duplicateFrame: () => void;
  /** Deletes the active frame and selects the one before it. Does nothing for the last frame. */
  deleteFrame: () => void;
  /** Moves the active frame by `offset` positions (negative is earlier) and keeps it selected. */
  moveFrame: (offset: number) => void;
  /** Sets how long the active frame shows when animated, in milliseconds. */
  setFrameDelay: (delayMs: number) => void;
  /** Sets how many times the animation plays; `0` loops forever. */
  setPlays: (plays: number) => void;
  /** Turns onion skin on or off. */
  setOnionSkin: (on: boolean) => void;
  /** The document as last saved or loaded from the store, or `null` if it was never saved. */
  savedDocument: PixelDocument | null;
  /** Whether {@link PixelEditor.document} differs from {@link PixelEditor.savedDocument}. */
  dirty: boolean;
  /** The current drawing tool. */
  tool: PixelTool;
  /** The current drawing color, as lowercase `#rrggbb`. */
  color: string;
  /** The current zoom, in screen pixels per artwork pixel. */
  zoom: number;
  /** The largest zoom allowed for this document; lower than {@link MAX_ZOOM} for big sheets. */
  maxZoom: number;
  /** The keyboard cursor's pixel, always inside the document. */
  cursor: PixelPoint;
  /** Whether there is an edit to undo. */
  canUndo: boolean;
  /** Whether there is an undone edit to redo. */
  canRedo: boolean;
  /** Changes the drawing tool. */
  setTool: (tool: PixelTool) => void;
  /** Changes the drawing color; it is stored in lowercase. */
  setColor: (color: string) => void;
  /** Changes the zoom, rounded and limited to {@link MIN_ZOOM} to `maxZoom`. */
  setZoom: (zoom: number) => void;
  /** Moves the keyboard cursor to a pixel, clamped to the document. */
  setCursor: (point: PixelPoint) => void;
  /** Moves the keyboard cursor by a number of columns and rows, clamped to the document. */
  moveCursor: (dx: number, dy: number) => void;
  /** Starts a stroke with the current tool and color as one undoable edit. */
  startStroke: () => void;
  /** Paints pixels of the active frame in the current stroke; ignored outside a stroke. */
  paint: (points: PixelPoint[]) => void;
  /** Ends the current stroke; ignored outside a stroke. */
  finishStroke: () => void;
  /** Paints or erases the pixel under the keyboard cursor as one undoable edit. */
  applyAtCursor: () => void;
  /** Undoes the last edit and selects the frame it changed. */
  undo: () => void;
  /** Redoes the last undone edit and selects the frame it changed. */
  redo: () => void;
  /**
   * Renames the document as an undoable edit, collapsing whitespace. Returns `false` if the name
   * is invalid or the editor is paused, and `true` if it was renamed or already had that name.
   */
  rename: (name: string) => boolean;
  /**
   * Replaces the spritesheet's animations as an undoable edit. Throws an `Error` if the document
   * is not a spritesheet, the editor is paused, or the animations are invalid.
   */
  setSheetAnimations: (animations: readonly SheetAnimation[]) => void;
  /**
   * Replaces the document and clears undo history, zoom, cursor and frame selection. With
   * `saved: true` the document counts as saved; otherwise it starts with unsaved changes.
   */
  load: (document: PixelDocument, options: { saved: boolean }) => void;
  /** Records a document as the saved version, so the editor is clean while it is current. */
  markSaved: (document: PixelDocument) => void;
  /**
   * Blocks new edits while another writer commits, and reports whether this editor has unsaved
   * or in-flight edits (including ones not yet rendered).
   */
  pause: () => { dirty: boolean };
  /** Allows edits again after {@link PixelEditor.pause}. */
  resume: () => void;
}

/**
 * Returns the state and actions of a pixel art editor for a document, with undo history, frames,
 * tools, zoom and a keyboard cursor.
 *
 * @param initial - The document to edit first.
 * @param initialSaved - The saved version of `initial`, or `null` if it was never saved, which
 *   makes the editor start dirty.
 */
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
      if (pausedRef.current || !current.sheet) throw new PixelArtError('sheetNotEditable');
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
