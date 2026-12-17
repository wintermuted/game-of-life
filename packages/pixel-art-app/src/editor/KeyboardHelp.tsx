import { Accordion } from '@wintermuted/ui-react';

const SHORTCUTS: readonly [string, string][] = [
  ['Arrows', 'Move cursor (Shift ×8)'],
  ['Space / Enter', 'Paint at cursor'],
  ['B / E', 'Pencil / eraser'],
  ['+ / −', 'Zoom'],
  ['Ctrl+Z', 'Undo'],
  ['Ctrl+Shift+Z', 'Redo'],
  ['Ctrl+S', 'Save'],
];

// Collapsed by default; the canvas references the list for screen readers.
export default function KeyboardHelp(): React.JSX.Element {
  return (
    <Accordion className="pixel-keyboard-help" title="Keyboard shortcuts">
      <dl id="keyboard-help" className="pixel-shortcuts">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys}>
            <dt>
              <kbd>{keys}</kbd>
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <p className="pixel-hint">Coordinates start at 0,0 in the top-left.</p>
    </Accordion>
  );
}
