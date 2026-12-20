import type { ReactElement } from 'react';
import { useStampPatterns } from '../hooks/useStampPatterns';
import { useStampMenu } from '../hooks/useStampMenu';
import type { GridControlsProps } from './GridControls.types';
import { StampPickerView } from './StampPickerView';

/**
 * Stamp search and category filter state. Each value is uncontrolled when
 * omitted, and its callback still fires.
 */
export interface StampSearchProps {
  /** The stamp search text. Kept internally when omitted. */
  searchQuery?: string;
  /** Called when the user types in the stamp search box. */
  onSearchQueryChange?: (query: string) => void;
  /** The category to filter by, or `'all'`. Kept internally when omitted. */
  selectedCategory?: string;
  /** Called when the user picks a category, or `'all'`. */
  onCategoryChange?: (category: string) => void;
}

/** Props for {@link StampPicker}. */
export type StampPickerProps = Pick<
  GridControlsProps,
  | 'selectedPaletteId'
  | 'activeEditTool'
  | 'onEditToolChange'
  | 'stampPattern'
  | 'onStampPatternSelect'
  | 'stampPreviewPattern'
  | 'stampPatternName'
  | 'stampRotation'
  | 'onRotateStamp'
  | 'rotateStampKeyPressToken'
> &
  StampSearchProps;

/**
 * Lets the user search, filter and pick a stamp pattern, and rotate the
 * selected stamp.
 */
export function StampPicker({
  rotateStampKeyPressToken = 0,
  ...props
}: StampPickerProps): ReactElement {
  const stamps = useStampPatterns(props);
  const menu = useStampMenu({
    rotateStampKeyPressToken,
    filteredPatternCount: stamps.filteredStampPatterns.length,
    selectedPattern: stamps.selectedPattern,
  });
  return <StampPickerView {...props} stamps={stamps} menu={menu} />;
}
