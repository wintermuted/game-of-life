import { Accordion, ColorPicker, ThemeSelect, ToggleGroup } from '@wintermuted/ui-react';
import { BackgroundMode, ViewSettings } from './view';

const BACKGROUND_PRESETS: readonly { value: string; label: string }[] = [
  { value: '#ffffff', label: 'White' },
  { value: '#000000', label: 'Black' },
  { value: '#7f8c8d', label: 'Gray' },
  { value: '#1e2a3a', label: 'Night' },
  { value: '#87ceeb', label: 'Sky' },
  { value: '#4caf50', label: 'Grass' },
  { value: '#f5deb3', label: 'Sand' },
  { value: '#ff00ff', label: 'Magenta' },
];

/** Props for {@link ViewPanel}. */
interface Props {
  /** The current view settings. */
  view: ViewSettings;
  /** Called when the user changes a setting, with the complete new settings. */
  onChange: (view: ViewSettings) => void;
  /** Whether to show the theme picker. Defaults to `true`. */
  showThemeSelect?: boolean;
}

/**
 * Lets the user change the editor's display settings: theme, the backdrop behind transparent
 * pixels and grid lines. These never change the artwork or its PNG.
 */
export default function ViewPanel({
  view,
  onChange,
  showThemeSelect = true,
}: Props): React.JSX.Element {
  const update = (patch: Partial<ViewSettings>) => onChange({ ...view, ...patch });
  const setBackgroundColor = (backgroundColor: string) =>
    update({ background: 'color', backgroundColor });
  return (
    <Accordion title="View" aria-label="View" open>
      <div className="pixel-stack">
        {showThemeSelect && <ThemeSelect label="Theme" />}
        <ToggleGroup<BackgroundMode>
          label="Background"
          value={view.background}
          onChange={(background) => update({ background })}
          options={[
            { value: 'checker', label: 'Checker', title: 'Show transparency as a checkerboard' },
            { value: 'none', label: 'None', title: 'Hide the transparency background' },
            { value: 'color', label: 'Color', title: 'Preview against a solid color' },
          ]}
        />
        {view.background === 'color' && (
          <div className="pixel-custom-color">
            <ColorPicker
              value={view.backgroundColor}
              groups={[{ id: 'backgrounds', label: 'Backgrounds', choices: BACKGROUND_PRESETS }]}
              onSelect={setBackgroundColor}
              onChange={setBackgroundColor}
              label="Background color"
              inputLabel="Pick a background color"
              hexLabel="Background hex color"
              invalidLabel="Enter a 6-digit hex color such as #ff8800"
              placement="right"
            />
            <span className="pixel-color-readout" data-testid="background-color">
              {view.backgroundColor}
            </span>
          </div>
        )}
        <ToggleGroup<'show' | 'hide'>
          label="Grid lines"
          value={view.gridLines ? 'show' : 'hide'}
          onChange={(value) => update({ gridLines: value === 'show' })}
          options={[
            { value: 'show', label: 'Show', title: 'Show lines between pixels (zoom 8× and up)' },
            { value: 'hide', label: 'Hide', title: 'Hide lines between pixels' },
          ]}
        />
        <p className="pixel-hint">View only: not saved in the artwork or its PNG.</p>
      </div>
    </Accordion>
  );
}
