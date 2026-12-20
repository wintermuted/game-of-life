import { useEffect, useRef, useState } from 'react';
import { DEFAULT_PALETTE_ID, getPaletteById, type ColorPalette } from '@game-of-life/ui';
import { useTranslation } from 'react-i18next';
import type { Dispatch, SetStateAction } from 'react';
import type * as React from 'react';
import type { BoardNotifications } from './useBoardNotifications';
/** Display state and handlers from {@link useBoardPresentation}. */
export interface BoardPresentation {
  /** The color new cells are drawn with. */
  activeDrawColor: string;
  /** Whether the grid previews the cells about to be born or die. */
  isBirthDeathPreviewEnabled: boolean;
  /** Sets {@link BoardPresentation.isBirthDeathPreviewEnabled}. */
  setIsBirthDeathPreviewEnabled: Dispatch<SetStateAction<boolean>>;
  /** Shows help text next to the hovered settings icon. */
  showSettingsPopover: (event: React.MouseEvent<HTMLSpanElement>, text: string) => void;
  /** Hides the settings help text. */
  hideSettingsPopover: () => void;
  /** Whether the board fills the window. */
  isBoardMaximized: boolean;
  /** The id of the color palette in use. */
  selectedPaletteId: string;
  /** The color palette in use. */
  selectedPalette: ColorPalette;
  /** Called when the user picks a palette. Resets the draw color to it. */
  handlePaletteChange: (paletteId: string) => void;
  /** Called when the user picks a draw color. */
  handleDrawColorChange: (color: string) => void;
  /** Called when the user commits a custom color; shows a notification. */
  handleCustomColorCommitted: (color: string) => void;
  /** Called when the pointer moves over the board, to show hidden controls. */
  handleBoardMouseMove: () => void;
  /** Copies the page URL to the clipboard and reports the result. */
  copyCurrentURL: () => void;
  /** Switches the board between maximized and normal size. */
  toggleBoardMaximized: () => void;
  /** The sidebar tab that is showing. */
  activeSidebarTab: 'patterns' | 'diagnostics';
  /** Sets {@link BoardPresentation.activeSidebarTab}. */
  setActiveSidebarTab: Dispatch<SetStateAction<'patterns' | 'diagnostics'>>;
  /** Whether cell data was copied in the last 1.5 seconds. */
  cellDataCopied: boolean;
  /** Copies the grid JSON to the clipboard. */
  copyCellData: (gridJSON: string) => void;
  /**
   * The settings help text and its viewport position in pixels, or `null`
   * when hidden.
   */
  settingsHoverPopover: { text: string; left: number; top: number } | null;
}

/**
 * Returns the playground's display state: palette, draw color, sidebar tab,
 * maximized board and settings help text.
 *
 * While the board is maximized, adds the `gol-board-maximized` class to
 * `document.body`.
 */
export function useBoardPresentation(input: {
  notifications: Pick<BoardNotifications, 'notify'>;
}): BoardPresentation {
  const { notify } = input.notifications;
  const { t } = useTranslation();
  const [activeSidebarTab, setActiveSidebarTab] = useState<'patterns' | 'diagnostics'>(
    'diagnostics',
  );

  const [isBoardMaximized, setIsBoardMaximized] = useState(false);

  const [showMaximizedControls, setShowMaximizedControls] = useState(true);

  const [cellDataCopied, setCellDataCopied] = useState(false);

  const [isBirthDeathPreviewEnabled, setIsBirthDeathPreviewEnabled] = useState(true);

  const [settingsHoverPopover, setSettingsHoverPopover] = useState<null | {
    text: string;
    left: number;
    top: number;
  }>(null);

  const maximizeControlsHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cellDataCopyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const [selectedPaletteId, setSelectedPaletteId] = useState(DEFAULT_PALETTE_ID);

  const [drawColor, setDrawColor] = useState(() => getPaletteById(DEFAULT_PALETTE_ID).liveCell);

  const selectedPalette = getPaletteById(selectedPaletteId);

  const activeDrawColor = drawColor;

  function handlePaletteChange(paletteId: string): void {
    console.info('Palette changed', paletteId);
    setSelectedPaletteId(paletteId);
    setDrawColor(getPaletteById(paletteId).liveCell);
  }

  function handleDrawColorChange(color: string): void {
    setDrawColor(color);
  }

  function handleCustomColorCommitted(color: string): void {
    notify(t('messages.customColorUpdated', { color }));
  }

  function showSettingsPopover(event: React.MouseEvent<HTMLSpanElement>, text: string): void {
    const iconBounds = event.currentTarget.getBoundingClientRect();
    setSettingsHoverPopover({
      text,
      left: iconBounds.right + 8,
      top: iconBounds.top + iconBounds.height / 2,
    });
  }

  function hideSettingsPopover(): void {
    setSettingsHoverPopover(null);
  }

  useEffect(() => {
    document.body.classList.toggle('gol-board-maximized', isBoardMaximized);

    return () => {
      document.body.classList.remove('gol-board-maximized');
    };
  }, [isBoardMaximized]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (maximizeControlsHideTimer.current) clearTimeout(maximizeControlsHideTimer.current);
      if (cellDataCopyTimer.current) clearTimeout(cellDataCopyTimer.current);
    };
  }, []);

  function copyCellData(gridJSON: string): void {
    navigator.clipboard.writeText(gridJSON).then(() => {
      if (!mountedRef.current) return;
      setCellDataCopied(true);
      if (cellDataCopyTimer.current) clearTimeout(cellDataCopyTimer.current);
      cellDataCopyTimer.current = setTimeout(() => setCellDataCopied(false), 1500);
    });
  }

  function scheduleMaximizedControlsHide(): void {
    if (maximizeControlsHideTimer.current) clearTimeout(maximizeControlsHideTimer.current);
    maximizeControlsHideTimer.current = setTimeout(() => {
      setShowMaximizedControls(false);
    }, 1600);
  }

  function handleBoardMouseMove(): void {
    if (!isBoardMaximized) return;
    if (!showMaximizedControls) {
      setShowMaximizedControls(true);
    }
    scheduleMaximizedControlsHide();
  }

  function copyCurrentURL(): void {
    const url = window.location.href;
    navigator.clipboard
      .writeText(url)
      .then(() => {
        notify(t('messages.urlCopied'));
      })
      .catch((err) => {
        console.error('Failed to copy URL:', err);
        notify(t('messages.urlCopyFailed'));
      });
  }

  function toggleBoardMaximized(): void {
    setIsBoardMaximized((previous) => {
      const next = !previous;

      if (next) {
        setShowMaximizedControls(true);
        scheduleMaximizedControlsHide();
      } else if (maximizeControlsHideTimer.current) {
        clearTimeout(maximizeControlsHideTimer.current);
      }

      return next;
    });
  }
  return {
    activeDrawColor,
    isBirthDeathPreviewEnabled,
    setIsBirthDeathPreviewEnabled,
    showSettingsPopover,
    hideSettingsPopover,
    isBoardMaximized,
    selectedPaletteId,
    selectedPalette,
    handlePaletteChange,
    handleDrawColorChange,
    handleCustomColorCommitted,
    handleBoardMouseMove,
    copyCurrentURL,
    toggleBoardMaximized,
    activeSidebarTab,
    setActiveSidebarTab,
    cellDataCopied,
    copyCellData,
    settingsHoverPopover,
  };
}
