import { useTranslation } from 'react-i18next';
import { Accordion } from '@wintermuted/ui-react';

/** The shortcuts the help lists: the key label, then the message that says what it does. */
const SHORTCUTS = [
  ['arrowsKey', 'arrows'],
  ['spaceEnterKey', 'paint'],
  ['toolsHotkey', 'tools'],
  ['zoomHotkey', 'zoom'],
  ['undoHotkey', 'undo'],
  ['redoHotkey', 'redo'],
  ['saveHotkey', 'save'],
] as const;

/**
 * Shows the editor's keyboard shortcuts in a section that is collapsed by default.
 *
 * The canvas references the list, by its `keyboard-help` id, for screen readers.
 */
export default function KeyboardHelp(): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <Accordion title={t('keyboard.title')}>
      <dl id="keyboard-help" className="pixel-shortcuts">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys}>
            <dt>
              <kbd>{t(`keyboard.${keys}`)}</kbd>
            </dt>
            <dd>{t(`keyboard.${action}`)}</dd>
          </div>
        ))}
      </dl>
      <p className="pixel-hint">{t('keyboard.origin')}</p>
    </Accordion>
  );
}
