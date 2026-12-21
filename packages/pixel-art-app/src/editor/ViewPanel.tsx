import { useTranslation } from 'react-i18next';
import { Accordion, ColorPicker, ToggleGroup } from '@wintermuted/ui-react';
import ThemeSelect from './ThemeSelect';
import { BackgroundMode, ViewSettings } from './view';

const EXAMPLE_HEX = '#ff8800';
/** The lowest zoom at which grid lines are drawn, as the Show button's tooltip says. */
const GRID_LINES_MIN_ZOOM = 8;

const BACKGROUND_PRESETS = [
  { value: '#ffffff', name: 'white' },
  { value: '#000000', name: 'black' },
  { value: '#7f8c8d', name: 'gray' },
  { value: '#1e2a3a', name: 'night' },
  { value: '#87ceeb', name: 'sky' },
  { value: '#4caf50', name: 'grass' },
  { value: '#f5deb3', name: 'sand' },
  { value: '#ff00ff', name: 'magenta' },
] as const;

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
  const { t } = useTranslation();
  const update = (patch: Partial<ViewSettings>) => onChange({ ...view, ...patch });
  const setBackgroundColor = (backgroundColor: string) =>
    update({ background: 'color', backgroundColor });
  return (
    <Accordion title={t('view.title')} aria-label={t('view.title')} open>
      <div className="pixel-stack">
        {showThemeSelect && <ThemeSelect />}
        <ToggleGroup<BackgroundMode>
          label={t('view.background')}
          value={view.background}
          onChange={(background) => update({ background })}
          options={[
            { value: 'checker', label: t('view.checker'), title: t('view.checkerTitle') },
            { value: 'none', label: t('view.none'), title: t('view.noneTitle') },
            { value: 'color', label: t('view.color'), title: t('view.colorTitle') },
          ]}
        />
        {view.background === 'color' && (
          <div className="pixel-custom-color">
            <ColorPicker
              value={view.backgroundColor}
              groups={[
                {
                  id: 'backgrounds',
                  label: t('view.backgrounds'),
                  choices: BACKGROUND_PRESETS.map((preset) => ({
                    value: preset.value,
                    label: t(`view.swatches.${preset.name}`),
                  })),
                },
              ]}
              onSelect={setBackgroundColor}
              onChange={setBackgroundColor}
              label={t('view.backgroundColor')}
              inputLabel={t('view.pickBackground')}
              hexLabel={t('view.backgroundHex')}
              invalidLabel={t('common.invalidHex', { example: EXAMPLE_HEX })}
              placement="right"
            />
            <span className="pixel-color-readout" data-testid="background-color" translate="no">
              {view.backgroundColor}
            </span>
          </div>
        )}
        <ToggleGroup<'show' | 'hide'>
          label={t('view.gridLines')}
          value={view.gridLines ? 'show' : 'hide'}
          onChange={(value) => update({ gridLines: value === 'show' })}
          options={[
            {
              value: 'show',
              label: t('view.show'),
              title: t('view.showTitle', { zoom: GRID_LINES_MIN_ZOOM }),
            },
            { value: 'hide', label: t('view.hide'), title: t('view.hideTitle') },
          ]}
        />
        <p className="pixel-hint">{t('view.hint')}</p>
      </div>
    </Accordion>
  );
}
