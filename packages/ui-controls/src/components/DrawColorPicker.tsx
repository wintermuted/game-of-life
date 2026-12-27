import { useId, useLayoutEffect, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { isolate, useFormatters } from '@game-of-life/i18n';
import { ColorPicker } from '@wintermuted/ui-react';
import { SYSTEM_DRAW_COLORS, type DrawColors } from '../hooks/useDrawColors';
import type { GridControlsProps } from './GridControls.types';

/** Props for {@link DrawColorPicker}. */
export interface DrawColorPickerProps extends Pick<
  GridControlsProps,
  'selectedPaletteId' | 'selectedDrawColor' | 'isGameRunning' | 'onCustomColorCommitted'
> {
  /**
   * Where the picker is shown.
   *
   * - `play`: a compact trigger in the edit toolbar that opens to the right.
   * - `edit`: a labeled picker that opens above.
   */
  variant: 'play' | 'edit';
  /** The hex value typed in the custom color input. */
  draftValue: DrawColors['customHexValue'];
  /** Called when the user types in the custom color input. */
  onDraftChange: DrawColors['setCustomHexValue'];
  /** The user's saved custom colors. */
  customColors: DrawColors['customColorSlots'];
  /** Called when the user picks a system or custom color. */
  onSelect: DrawColors['selectColor'];
  /** Called when the user changes the color with the custom color input. */
  onChange: DrawColors['changeColor'];
}

/** Lets the user pick the draw color from system and custom colors. */
export function DrawColorPicker({
  variant,
  draftValue,
  onDraftChange,
  customColors,
  onSelect,
  onChange,
  selectedDrawColor,
  isGameRunning,
  onCustomColorCommitted,
}: DrawColorPickerProps): ReactElement {
  const { t } = useTranslation();
  const { formatNumber } = useFormatters();
  const inputId = useId();
  const systemLabel = t('controls.systemColors');
  const customLabel = t('controls.customColors');
  // ColorPicker gives each swatch its bare hex code as a native title, and right-to-left text draws
  // `#f97316` as `f97316#`. Isolate the titles until @wintermuted/ui-react does. React leaves a
  // title alone until the swatch's color changes, which re-renders this picker and runs this again.
  useLayoutEffect(() => {
    const picker = document.getElementById(inputId)?.closest('.wm-color-picker');
    for (const swatch of picker?.querySelectorAll<HTMLElement>('.wm-color-swatch[title]') ?? []) {
      if (!swatch.title.startsWith('\u2068')) swatch.title = isolate(swatch.title);
    }
  });
  return (
    <ColorPicker
      value={selectedDrawColor}
      inputId={inputId}
      draftValue={draftValue}
      onDraftChange={onDraftChange}
      label={variant === 'play' ? t('controls.drawColor') : t('colors.title')}
      inputLabel={t('controls.customColor')}
      hexLabel={t('controls.customColorHex')}
      invalidLabel={t('invalidHex', { ns: 'uiControls' })}
      groups={[
        {
          id: 'system',
          label: systemLabel,
          choices: SYSTEM_DRAW_COLORS.map((value) => ({
            value,
            label: t('controls.colorChoice', { group: systemLabel, color: value }),
          })),
        },
        {
          id: 'custom',
          label: customLabel,
          choices: customColors.map((value, index) => ({
            value,
            label: t('controls.customColorChoice', {
              group: customLabel,
              position: formatNumber(index + 1),
              color: value,
            }),
          })),
        },
      ]}
      onSelect={onSelect}
      onChange={onChange}
      onCommit={onCustomColorCommitted}
      disabled={isGameRunning}
      placement={variant === 'play' ? 'right' : 'above'}
      triggerClassName={
        variant === 'play'
          ? 'btn btn-sm btn-secondary-neutral grid-controls-edit-tool-button grid-controls-edit-tool-button-right'
          : undefined
      }
    />
  );
}
