import { ColorPicker, ToggleGroup } from '@wintermuted/ui-react';

const DEFAULT_PALETTE: readonly { value: string; label: string }[] = [
  { value: '#000000', label: 'Black' },
  { value: '#ffffff', label: 'White' },
  { value: '#7f8c8d', label: 'Gray' },
  { value: '#c0392b', label: 'Red' },
  { value: '#e67e22', label: 'Orange' },
  { value: '#f1c40f', label: 'Yellow' },
  { value: '#27ae60', label: 'Green' },
  { value: '#16a085', label: 'Teal' },
  { value: '#1f6feb', label: 'Blue' },
  { value: '#8e44ad', label: 'Purple' },
  { value: '#e84393', label: 'Pink' },
  { value: '#6d4c41', label: 'Brown' },
];

function toRgbLabel(color: string): string {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return `RGB ${r}, ${g}, ${b}`;
}

interface Props {
  color: string;
  onChange: (color: string) => void;
}

export default function Palette({ color, onChange }: Props): React.JSX.Element {
  const inPalette = DEFAULT_PALETTE.some((choice) => choice.value === color);
  return (
    <div className="pixel-stack">
      <ToggleGroup
        label="Palette"
        className="pixel-palette"
        appearance="swatches"
        orientation="horizontal"
        value={inPalette ? color : ''}
        onChange={onChange}
        options={DEFAULT_PALETTE.map((choice) => ({
          value: choice.value,
          label: <span className="pixel-sr-only">{choice.label}</span>,
          swatchColor: choice.value,
          title: `${choice.label} ${choice.value}`,
        }))}
      />
      <div className="pixel-custom-color">
        <ColorPicker
          value={color}
          groups={[{ id: 'palette', label: 'Palette', choices: DEFAULT_PALETTE }]}
          onSelect={onChange}
          onChange={onChange}
          label="Custom color"
          inputLabel="Pick a custom RGB color"
          hexLabel="Hex color"
          invalidLabel="Enter a 6-digit hex color such as #ff8800"
          placement="right"
        />
        <span className="pixel-color-readout" data-testid="active-color">
          {color} · {toRgbLabel(color)}
        </span>
      </div>
    </div>
  );
}
