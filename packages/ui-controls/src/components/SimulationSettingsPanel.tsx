import type { MouseEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

const INFO_GLYPH = 'i';

/** Props for {@link SimulationSettingsPanel}. */
export interface SimulationSettingsPanelProps {
  /** Whether the stability overlay is on. */
  stabilityOverlayEnabled: boolean;
  /** Whether the birth and death preview is on. */
  birthDeathPreviewEnabled: boolean;
  /** Called when the user toggles the stability overlay, with the new state. */
  onStabilityOverlayChange: (enabled: boolean) => void;
  /** Called when the user toggles the birth/death preview, with its state. */
  onBirthDeathPreviewChange: (enabled: boolean) => void;
  /**
   * Called when the pointer enters a setting's help icon, with the mouse event
   * and the setting's description.
   */
  onShowHelp: (event: MouseEvent<HTMLSpanElement>, description: string) => void;
  /** Called when the pointer leaves a setting's help icon. */
  onHideHelp: () => void;
}

/**
 * Lets the user toggle the stability overlay and the birth and death preview.
 */
export function SimulationSettingsPanel({
  stabilityOverlayEnabled,
  birthDeathPreviewEnabled,
  onStabilityOverlayChange,
  onBirthDeathPreviewChange,
  onShowHelp,
  onHideHelp,
}: SimulationSettingsPanelProps): ReactElement {
  const { t } = useTranslation();
  const settings = [
    {
      id: 'stability',
      checked: stabilityOverlayEnabled,
      onChange: onStabilityOverlayChange,
      label: t('diagnostics.stabilityOverlayEnabled'),
      description: t('diagnostics.stabilityOverlayDescription'),
    },
    {
      id: 'birthDeath',
      checked: birthDeathPreviewEnabled,
      onChange: onBirthDeathPreviewChange,
      label: t('diagnostics.birthDeathPreviewEnabled'),
      description: t('diagnostics.birthDeathPreviewDescription'),
    },
  ];
  return (
    <div className="wm-toggle-list">
      {settings.map((setting) => (
        <div className="settings-toggle-item" key={setting.id}>
          <span className="rules-checkbox-main">
            <label className="rules-checkbox-row">
              <input
                type="checkbox"
                className="rules-checkbox-input"
                checked={setting.checked}
                onChange={(event) => setting.onChange(event.target.checked)}
              />
              <span className="rules-checkbox-label">{setting.label}</span>
            </label>
            <span className="rules-popover-wrap">
              <span
                className="rules-popover-trigger"
                aria-label={setting.description}
                role="img"
                onMouseEnter={(event) => onShowHelp(event, setting.description)}
                onMouseLeave={onHideHelp}
              >
                <span className="rules-popover-trigger-icon" aria-hidden="true" translate="no">
                  {INFO_GLYPH}
                </span>
              </span>
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
