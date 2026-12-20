import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Pattern } from '@game-of-life/core';

const STAMP_MENU_BOTTOM_CLEARANCE_PX = 10;
const STAMP_MENU_SCROLL_OFFSET_PX = 46;

/** The inputs to {@link useStampMenu}. */
interface Props {
  /**
   * A counter bumped each time the rotate hotkey is pressed. Each new
   * positive value sets `isRotateStampKeyPressed` for 140 ms.
   */
  rotateStampKeyPressToken: number;
  /** The number of patterns in the menu. Resizes the menu when it changes. */
  filteredPatternCount: number;
  /** The selected stamp pattern. Resizes the menu when it changes. */
  selectedPattern: Pattern | null;
}

/** The stamp menu refs, sizing and key state from {@link useStampMenu}. */
export interface StampMenu {
  /** The ref to attach to the stamp menu's `<details>` element. */
  stampMenuRef: RefObject<HTMLDetailsElement | null>;
  /** The ref to attach to the stamp menu panel. */
  stampMenuPanelRef: RefObject<HTMLDivElement | null>;
  /**
   * The panel's maximum height in pixels, so it stays inside the board, or
   * `null` when the menu is closed or not measured yet.
   */
  stampMenuMaxHeight: number | null;
  /**
   * The maximum height of the menu's scrolling list in pixels, at least
   * `112`, or `undefined` when `stampMenuMaxHeight` is `null`.
   */
  stampMenuScrollMaxHeight: number | undefined;
  /** Whether the rotate hotkey was just pressed. */
  isRotateStampKeyPressed: boolean;
  /** Called when the stamp menu opens or closes. */
  onToggle: (event: React.SyntheticEvent<HTMLDetailsElement>) => void;
}

/**
 * Returns the refs and state that size the open stamp menu to fit inside the
 * board stage, and flash the rotate button when the rotate hotkey is pressed.
 *
 * While the menu is open, it is measured again on each window resize.
 */
export function useStampMenu({
  rotateStampKeyPressToken,
  filteredPatternCount,
  selectedPattern,
}: Props): StampMenu {
  const [isRotateStampKeyPressed, setIsRotateStampKeyPressed] = useState(false);
  const [stampMenuMaxHeight, setStampMenuMaxHeight] = useState<number | null>(null);
  const [isStampMenuOpen, setIsStampMenuOpen] = useState(false);
  const stampMenuRef = useRef<HTMLDetailsElement | null>(null);
  const stampMenuPanelRef = useRef<HTMLDivElement | null>(null);

  const updateStampMenuMaxHeight = useCallback((): void => {
    const stampMenuElement = stampMenuRef.current;
    const stampMenuPanelElement = stampMenuPanelRef.current;
    if (!stampMenuElement || !stampMenuPanelElement || !stampMenuElement.open) return;

    const boardStageElement = stampMenuElement.closest('.grid-stage');
    if (!boardStageElement) return;

    const boardStageRect = boardStageElement.getBoundingClientRect();
    const panelRect = stampMenuPanelElement.getBoundingClientRect();
    const availableHeight = Math.floor(
      boardStageRect.bottom - STAMP_MENU_BOTTOM_CLEARANCE_PX - panelRect.top,
    );
    if (availableHeight <= 0) return;
    setStampMenuMaxHeight(availableHeight);
  }, []);

  useEffect(() => {
    if (!isStampMenuOpen) return;
    const frame = requestAnimationFrame(updateStampMenuMaxHeight);
    window.addEventListener('resize', updateStampMenuMaxHeight);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateStampMenuMaxHeight);
    };
  }, [isStampMenuOpen, updateStampMenuMaxHeight]);

  useEffect(() => {
    if (!isStampMenuOpen) return;
    const frame = requestAnimationFrame(updateStampMenuMaxHeight);
    return () => cancelAnimationFrame(frame);
  }, [filteredPatternCount, isStampMenuOpen, selectedPattern, updateStampMenuMaxHeight]);

  useEffect(() => {
    if (rotateStampKeyPressToken <= 0) return;
    setIsRotateStampKeyPressed(true);
    const timer = setTimeout(() => setIsRotateStampKeyPressed(false), 140);
    return () => clearTimeout(timer);
  }, [rotateStampKeyPressToken]);

  function onToggle(event: React.SyntheticEvent<HTMLDetailsElement>): void {
    const nextOpen = event.currentTarget.open;
    setIsStampMenuOpen(nextOpen);
    if (!nextOpen) setStampMenuMaxHeight(null);
  }

  return {
    stampMenuRef,
    stampMenuPanelRef,
    stampMenuMaxHeight,
    stampMenuScrollMaxHeight:
      stampMenuMaxHeight !== null
        ? Math.max(112, stampMenuMaxHeight - STAMP_MENU_SCROLL_OFFSET_PX)
        : undefined,
    isRotateStampKeyPressed,
    onToggle,
  };
}
