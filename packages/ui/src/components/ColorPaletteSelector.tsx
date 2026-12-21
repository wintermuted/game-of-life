import { COLOR_PALETTES } from '../constants/colors';
import { useTranslation } from 'react-i18next';
import { translateOrDefault } from '@game-of-life/i18n';
import { ToggleGroup } from '@wintermuted/ui-react';
import type { ReactElement } from 'react';

/** Props for {@link ColorPaletteSelector}. */
interface Props {
  /** The `id` of the palette that is currently selected. */
  selectedPaletteId: string;
  /** Called when the user picks a palette, with the palette's `id`. */
  onPaletteChange: (paletteId: string) => void;
  /** Whether the palette buttons are disabled. Defaults to `false`. */
  disabled?: boolean;
}

/** Lets the user pick a cell color palette from a list of swatches. */
function ColorPaletteSelector({
  selectedPaletteId,
  onPaletteChange,
  disabled = false,
}: Props): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="ColorPaletteSelector">
      <h5>{t('colors.title')}</h5>
      <ToggleGroup
        options={COLOR_PALETTES.map((palette) => ({
          value: palette.id,
          label: translateOrDefault(t, `palettes.${palette.id}.name`, palette.name),
          swatchColor: palette.liveCell,
          title: translateOrDefault(
            t,
            `palettes.${palette.id}.description`,
            palette.description || palette.name,
          ),
        }))}
        value={selectedPaletteId}
        onChange={onPaletteChange}
        label={t('colors.title')}
        disabled={disabled}
        orientation="vertical"
        appearance="swatches"
        fullWidth
      />
    </div>
  );
}

export default ColorPaletteSelector;
