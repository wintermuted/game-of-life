import type { CSSProperties, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Filter, RotateCw, Stamp } from 'lucide-react';
import { isolate } from '@game-of-life/i18n';
import { PatternPreview } from '@game-of-life/ui-patterns';
import { getPaletteById, useDetailsMenu } from '@game-of-life/ui';
import type { StampPatterns } from '../hooks/useStampPatterns';
import type { StampMenu } from '../hooks/useStampMenu';
import type { GridControlsProps } from './GridControls.types';
import { getGridSignature, highlightSearchMatch } from './stampSearch';

/** Props for {@link StampPickerView}. */
interface Props extends Pick<
  GridControlsProps,
  | 'selectedPaletteId'
  | 'activeEditTool'
  | 'onEditToolChange'
  | 'stampPreviewPattern'
  | 'stampPatternName'
  | 'stampRotation'
  | 'onRotateStamp'
> {
  /** The stamp search, filter and selection state from `useStampPatterns`. */
  stamps: StampPatterns;
  /** The stamp menu refs and sizing from `useStampMenu`. */
  menu: StampMenu;
}

/**
 * Returns the stamp menu panel's size limits, or `undefined` until the open menu is measured.
 * The width goes to the stylesheet as `--grid-controls-stamp-menu-max-width`, which keeps the
 * panel's usual minimum width when the board has room for it.
 *
 * @param maxHeight - The panel's maximum height in pixels, or `null` for none.
 * @param maxWidth - The room for the panel's width in pixels, or `null` for none.
 */
function getStampMenuPanelStyle(
  maxHeight: number | null,
  maxWidth: number | null,
): CSSProperties | undefined {
  if (maxHeight === null && maxWidth === null) return undefined;
  return {
    ...(maxHeight !== null && { maxHeight: `${maxHeight}px` }),
    ...(maxWidth !== null && { '--grid-controls-stamp-menu-max-width': `${maxWidth}px` }),
  } as CSSProperties;
}

/**
 * Shows the stamp button with its pattern menu, search box and category
 * filter, and the rotate stamp button.
 */
export function StampPickerView({
  stamps,
  menu,
  selectedPaletteId,
  activeEditTool,
  onEditToolChange,
  stampPreviewPattern,
  stampPatternName,
  stampRotation,
  onRotateStamp,
}: Props): ReactElement {
  const { t } = useTranslation();
  const stampLabel = t('controls.stamp');
  const stampPatternsLabel = t('controls.stampPatterns');
  const currentStampSelectionLabel = t('controls.currentStampSelection');
  const searchStampPatternsLabel = t('controls.searchStampPatterns');
  const filterStampCategoryLabel = t('controls.filterStampCategory');
  const allStampCategoriesLabel = t('controls.allStampCategories');
  const rotateStampLabel = t('controls.rotateStamp');
  const stampRotationLabel = t('controls.stampRotation', { degrees: stampRotation });
  const rotateStampHotkeyLabel = t('controls.rotateStampHotkey');
  const customStampLabel = t('patterns.custom');
  const stampTooltipName = stampPatternName || customStampLabel;
  // A built-in pattern's name isn't translated, but the label for a custom stamp is.
  const stampNameTranslate = stampTooltipName === customStampLabel ? undefined : 'no';
  const selectedPalette = getPaletteById(selectedPaletteId);
  const {
    stampSearchQuery,
    setStampSearchQuery,
    selectedStampCategory,
    setSelectedStampCategory,
    activeStampSignature,
    selectedPattern,
    visibleStampCategoryOptions,
    filteredStampPatterns,
    selectPattern,
    closeCategoryMenu,
  } = stamps;
  const {
    stampMenuRef,
    stampMenuPanelRef,
    stampMenuMaxHeight,
    stampMenuMaxWidth,
    stampMenuScrollMaxHeight,
    isRotateStampKeyPressed,
  } = menu;
  const stampMenu = useDetailsMenu(stampMenuRef);
  const categoryMenu = useDetailsMenu();
  // On a narrow board the category list opens over the stamp list, so both share its height limit.
  const stampListStyle = stampMenuScrollMaxHeight
    ? { maxHeight: `${stampMenuScrollMaxHeight}px` }
    : undefined;

  return (
    <div className="grid-controls-stamp-group">
      <span className="grid-controls-stamp-preview-trigger">
        <details
          className="grid-controls-stamp-menu"
          aria-label={stampPatternsLabel}
          {...stampMenu}
          onToggle={menu.onToggle}
        >
          <summary
            className={`btn btn-sm ${activeEditTool === 'stamp' ? 'btn-primary' : 'btn-secondary-neutral'} grid-controls-stamp-menu-trigger grid-controls-edit-tool-button grid-controls-edit-tool-button-left`}
            aria-label={stampLabel}
            onClick={() => onEditToolChange?.('stamp')}
          >
            {stampPreviewPattern ? (
              <span className="grid-controls-stamp-selected-preview" aria-hidden="true">
                <PatternPreview grid={stampPreviewPattern} size={22} palette={selectedPalette} />
              </span>
            ) : (
              <Stamp size={12} />
            )}
          </summary>
          {stampPreviewPattern && (
            <span className="grid-controls-stamp-preview-popover" role="tooltip" aria-hidden="true">
              <PatternPreview grid={stampPreviewPattern} size={72} palette={selectedPalette} />
              <span className="grid-controls-stamp-preview-popover-meta">
                <span className="grid-controls-stamp-preview-popover-title">
                  <bdi translate={stampNameTranslate}>{stampTooltipName}</bdi>
                </span>
                <span className="grid-controls-stamp-preview-popover-rotation">
                  {stampRotationLabel}
                </span>
              </span>
            </span>
          )}
          <div
            className="grid-controls-stamp-menu-panel"
            ref={stampMenuPanelRef}
            style={getStampMenuPanelStyle(stampMenuMaxHeight, stampMenuMaxWidth)}
          >
            <div className="grid-controls-stamp-search-row">
              <input
                className="grid-controls-stamp-search"
                type="search"
                value={stampSearchQuery}
                onChange={(event) => setStampSearchQuery(event.target.value)}
                placeholder={searchStampPatternsLabel}
                aria-label={searchStampPatternsLabel}
              />
              <details className="grid-controls-stamp-category-filter" {...categoryMenu}>
                <summary
                  className={`grid-controls-stamp-category-filter-trigger${selectedStampCategory !== 'all' ? ' is-active' : ''}`}
                  aria-label={filterStampCategoryLabel}
                  title={filterStampCategoryLabel}
                >
                  <Filter size={12} aria-hidden="true" />
                </summary>
                <div
                  className="grid-controls-stamp-category-filter-menu"
                  role="menu"
                  aria-label={filterStampCategoryLabel}
                  style={stampListStyle}
                >
                  {visibleStampCategoryOptions.map((categoryOption) => {
                    const optionLabel =
                      categoryOption === 'all' ? allStampCategoriesLabel : categoryOption;

                    return (
                      <button
                        key={categoryOption}
                        className="grid-controls-stamp-category-filter-item"
                        type="button"
                        role="menuitem"
                        onClick={(event) => {
                          setSelectedStampCategory(categoryOption);
                          closeCategoryMenu(event.currentTarget);
                        }}
                      >
                        {optionLabel}
                      </button>
                    );
                  })}
                </div>
              </details>
            </div>
            <div className="grid-controls-stamp-menu-scroll" style={stampListStyle}>
              <div
                className="grid-controls-stamp-menu-list"
                role="menu"
                aria-label={stampPatternsLabel}
              >
                {filteredStampPatterns.map((pattern) => {
                  const signature = getGridSignature(pattern.grid);
                  const isActive = activeStampSignature === signature;
                  return (
                    <button
                      key={pattern.name}
                      className={`grid-controls-stamp-menu-item${isActive ? ' is-active' : ''}`}
                      type="button"
                      role="menuitem"
                      onClick={(event) => selectPattern(event, pattern)}
                    >
                      <PatternPreview grid={pattern.grid} size={34} palette={selectedPalette} />
                      <span className="grid-controls-stamp-menu-item-meta">
                        <span>
                          <bdi translate="no">
                            {highlightSearchMatch(pattern.name, stampSearchQuery)}
                          </bdi>
                        </span>
                        <span className="grid-controls-stamp-menu-category">
                          {highlightSearchMatch(pattern.category, stampSearchQuery)}
                        </span>
                      </span>
                    </button>
                  );
                })}
                {filteredStampPatterns.length === 0 && (
                  <p className="grid-controls-stamp-search-empty">
                    {t('controls.noStampPatternsFound')}
                  </p>
                )}
              </div>
              {selectedPattern && (
                <div className="grid-controls-stamp-menu-current" aria-live="polite">
                  <p className="grid-controls-stamp-menu-current-label">
                    {currentStampSelectionLabel}
                  </p>
                  <div className="grid-controls-stamp-menu-item is-active">
                    <PatternPreview
                      grid={stampPreviewPattern ?? selectedPattern.grid}
                      size={34}
                      palette={selectedPalette}
                    />
                    <span className="grid-controls-stamp-menu-item-meta">
                      <span>
                        <bdi translate={stampNameTranslate}>{stampTooltipName}</bdi>
                      </span>
                      <span className="grid-controls-stamp-menu-category">
                        {selectedPattern.category}
                      </span>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </details>
      </span>
      <span
        className="control-tooltip-trigger"
        data-tooltip={t('controls.withHotkey', {
          label: rotateStampLabel,
          hotkey: isolate(rotateStampHotkeyLabel),
        })}
      >
        <button
          className={`btn btn-sm ${activeEditTool === 'stamp' ? 'btn-primary' : 'btn-secondary-neutral'} grid-controls-edit-tool-button grid-controls-edit-tool-button-right grid-controls-stamp-rotate${isRotateStampKeyPressed ? ' is-key-pressed' : ''}`}
          type="button"
          onClick={onRotateStamp}
          aria-label={rotateStampLabel}
        >
          <RotateCw size={12} />
        </button>
      </span>
    </div>
  );
}
