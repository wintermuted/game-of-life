import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

const OPEN_BRACE = '{\n';
const CLOSE_BRACE = '}';
const EMPTY_OBJECT = '{\n}';
const INDENT = '  ';
const QUOTE = '"';
const COLON = ': ';
const COMMA = ',';
const NEWLINE = '\n';

/** Props for {@link CellDataInspector}. */
export interface CellDataInspectorProps {
  /** The painted cells as `[coordinate, color]` pairs, in display order. */
  entries: readonly (readonly [string, string])[];
  /** Whether the data was just copied. Switches the button to `copiedLabel`. */
  copied: boolean;
  /** Called when the user clicks the copy button. */
  onCopy: () => void;
  /** Called when the user clicks a coordinate, with that coordinate key. */
  onCoordinateSelect: (coordinate: string) => void;
  /** The copy button text. Defaults to the translated `controls.copy`. */
  copyLabel?: string;
  /** The copy button text after copying. Defaults to the translated `controls.copied`. */
  copiedLabel?: string;
}

/**
 * Shows cell colors as a JSON object with a copy button and clickable
 * coordinates.
 */
export function CellDataInspector({
  entries,
  copied,
  onCopy,
  onCoordinateSelect,
  copyLabel,
  copiedLabel,
}: CellDataInspectorProps): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="code-sample" data-lang="json">
      <button className="code-copy-btn" type="button" onClick={onCopy}>
        {copied ? (copiedLabel ?? t('controls.copied')) : (copyLabel ?? t('controls.copy'))}
      </button>
      <pre className="code-block" dir="ltr">
        <code className="language-json" translate="no">
          {entries.length === 0 ? (
            EMPTY_OBJECT
          ) : (
            <>
              <span>{OPEN_BRACE}</span>
              {entries.map(([coordinate, cellColor], index) => (
                <span className="code-block-line" key={coordinate}>
                  <span>{INDENT}</span>
                  <button
                    className="diagnostics-coordinate-button"
                    type="button"
                    onClick={() => onCoordinateSelect(coordinate)}
                  >
                    {QUOTE}
                    {coordinate}
                    {QUOTE}
                  </button>
                  <span>
                    {COLON}
                    {JSON.stringify(cellColor)}
                    {index < entries.length - 1 ? COMMA : null}
                  </span>
                  {NEWLINE}
                </span>
              ))}
              <span>{CLOSE_BRACE}</span>
            </>
          )}
        </code>
      </pre>
    </div>
  );
}
