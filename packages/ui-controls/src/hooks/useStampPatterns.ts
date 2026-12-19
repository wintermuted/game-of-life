import { useState } from 'react';
import { patterns, type Pattern } from '@game-of-life/core';
import type { GridControlsProps } from '../components/GridControls.types';
import { getGridSignature } from '../components/stampSearch';
import type { StampSearchProps } from '../components/StampPicker';

/** The props that {@link useStampPatterns} reads. */
type Props = Pick<GridControlsProps, 'stampPattern' | 'onStampPatternSelect' | 'onEditToolChange'> &
  StampSearchProps;

/** The search, filter and selection state from {@link useStampPatterns}. */
export interface StampPatterns {
  /** The current search text. */
  stampSearchQuery: string;
  /** Sets the search text and calls `onSearchQueryChange`. */
  setStampSearchQuery: (query: string) => void;
  /** The category stamps are filtered by, or `'all'`. */
  selectedStampCategory: string;
  /** Sets the category filter and calls `onCategoryChange`. */
  setSelectedStampCategory: (category: string) => void;
  /** The signature of the selected stamp, or `null` when none is selected. */
  activeStampSignature: string | null;
  /**
   * The built-in pattern that matches the selected stamp, or `null` when
   * none is selected or it matches no built-in pattern.
   */
  selectedPattern: Pattern | null;
  /** The category filter options, sorted, minus the selected one. */
  visibleStampCategoryOptions: string[];
  /**
   * The built-in patterns that match the search and category, minus the
   * selected stamp.
   */
  filteredStampPatterns: Pattern[];
  /**
   * Makes a pattern the stamp, switches to the stamp tool, clears the search
   * and closes the stamp menu that contains the clicked button.
   */
  selectPattern: (event: React.MouseEvent<HTMLButtonElement>, pattern: Pattern) => void;
  /** Closes the category filter menu that contains `target`, if any. */
  closeCategoryMenu: (target: EventTarget | null) => void;
}

/**
 * Returns the stamp picker's search, category filter and selection state for
 * the built-in patterns.
 */
export function useStampPatterns({
  stampPattern,
  onStampPatternSelect,
  onEditToolChange,
  searchQuery,
  onSearchQueryChange,
  selectedCategory,
  onCategoryChange,
}: Props): StampPatterns {
  const [localQuery, setLocalQuery] = useState('');
  const [localCategory, setLocalCategory] = useState('all');
  const stampSearchQuery = searchQuery ?? localQuery;
  const selectedStampCategory = selectedCategory ?? localCategory;
  function setStampSearchQuery(query: string): void {
    setLocalQuery(query);
    onSearchQueryChange?.(query);
  }
  function setSelectedStampCategory(category: string): void {
    setLocalCategory(category);
    onCategoryChange?.(category);
  }
  const activeStampSignature = stampPattern ? getGridSignature(stampPattern) : null;
  const selectedPattern = activeStampSignature
    ? (patterns.find((pattern) => getGridSignature(pattern.grid) === activeStampSignature) ?? null)
    : null;

  function closeClosestStampMenu(target: EventTarget | null): void {
    if (!(target instanceof HTMLElement)) return;
    const menu = target.closest('.grid-controls-stamp-menu') as HTMLDetailsElement | null;
    if (menu) {
      menu.open = false;
    }
  }

  function handleStampPatternSelection(
    event: React.MouseEvent<HTMLButtonElement>,
    pattern: Pattern,
  ): void {
    onStampPatternSelect?.(pattern.grid);
    onEditToolChange?.('stamp');
    setStampSearchQuery('');
    closeClosestStampMenu(event.currentTarget);
  }

  function closeClosestStampCategoryMenu(target: EventTarget | null): void {
    if (!(target instanceof HTMLElement)) return;
    const menu = target.closest(
      '.grid-controls-stamp-category-filter',
    ) as HTMLDetailsElement | null;
    if (menu) {
      menu.open = false;
    }
  }

  const stampCategoryOptions = [
    'all',
    ...Array.from(new Set(patterns.map((pattern) => pattern.category))).sort((a, b) =>
      a.localeCompare(b),
    ),
  ];
  const visibleStampCategoryOptions = stampCategoryOptions.filter(
    (categoryOption) => categoryOption !== selectedStampCategory,
  );
  const normalizedStampSearchQuery = stampSearchQuery.trim().toLowerCase();

  const filteredStampPatterns = patterns.filter((pattern) => {
    const signature = getGridSignature(pattern.grid);
    if (signature === activeStampSignature) {
      return false;
    }

    if (selectedStampCategory !== 'all' && pattern.category !== selectedStampCategory) {
      return false;
    }

    if (!normalizedStampSearchQuery) {
      return true;
    }

    const name = pattern.name.toLowerCase();
    const category = pattern.category.toLowerCase();
    return (
      name.includes(normalizedStampSearchQuery) || category.includes(normalizedStampSearchQuery)
    );
  });

  return {
    stampSearchQuery,
    setStampSearchQuery,
    selectedStampCategory,
    setSelectedStampCategory,
    activeStampSignature,
    selectedPattern,
    visibleStampCategoryOptions,
    filteredStampPatterns,
    selectPattern: handleStampPatternSelection,
    closeCategoryMenu: closeClosestStampCategoryMenu,
  };
}
