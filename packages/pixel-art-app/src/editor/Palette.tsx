import { useTranslation } from 'react-i18next';
import { ColorPicker, ToggleGroup } from '@wintermuted/ui-react';

const EXAMPLE_HEX = '#ff8800';

const DEFAULT_PALETTE = [
  { value: '#000000', name: 'black' },
  { value: '#ffffff', name: 'white' },
  { value: '#7f8c8d', name: 'gray' },
  { value: '#c0392b', name: 'red' },
  { value: '#e67e22', name: 'orange' },
  { value: '#f1c40f', name: 'yellow' },
  { value: '#27ae60', name: 'green' },
  { value: '#16a085', name: 'teal' },
  { value: '#1f6feb', name: 'blue' },
  { value: '#8e44ad', name: 'purple' },
  { value: '#e84393', name: 'pink' },
  { value: '#6d4c41', name: 'brown' },
] as const;

/** Props for {@link Palette}. */
interface Props {
  /** The active drawing color, as a `#rrggbb` hex string. */
  color: string;
  /** Called with the `#rrggbb` color the user picks from the palette or the custom color picker. */
  onChange: (color: string) => void;
}

/**
 * Shows the preset color swatches and a custom color picker, and the active color in hex and RGB.
 */
export default function Palette({ color, onChange }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const inPalette = DEFAULT_PALETTE.some((choice) => choice.value === color);
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  const choices = DEFAULT_PALETTE.map((choice) => ({
    value: choice.value,
    label: t(`palette.colors.${choice.name}`),
  }));
  return (
    <div className="pixel-stack">
      <ToggleGroup
        label={t('palette.label')}
        className="pixel-palette"
        appearance="swatches"
        orientation="horizontal"
        value={inPalette ? color : ''}
        onChange={onChange}
        options={choices.map((choice) => ({
          value: choice.value,
          label: <span className="pixel-sr-only">{choice.label}</span>,
          swatchColor: choice.value,
          title: t('palette.swatch', { name: choice.label, value: choice.value }),
        }))}
      />
      <div className="pixel-custom-color">
        <ColorPicker
          value={color}
          groups={[{ id: 'palette', label: t('palette.label'), choices }]}
          onSelect={onChange}
          onChange={onChange}
          label={t('palette.custom')}
          inputLabel={t('palette.pick')}
          hexLabel={t('palette.hex')}
          invalidLabel={t('common.invalidHex', { example: EXAMPLE_HEX })}
          placement="right"
        />
        <span className="pixel-color-readout" data-testid="active-color">
          <span translate="no">{color}</span> · {t('palette.rgb', { r, g, b })}
        </span>
      </div>
    </div>
  );
}
