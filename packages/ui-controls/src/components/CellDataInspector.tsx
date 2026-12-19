import type { ReactElement } from 'react';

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
  /** The copy button text. Defaults to `'Copy'`. */
  copyLabel?: string;
  /** The copy button text after copying. Defaults to `'Copied!'`. */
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
  copyLabel = 'Copy',
  copiedLabel = 'Copied!',
}: CellDataInspectorProps): ReactElement {
  return (
    <div className="code-sample" data-lang="json">
      <button className="code-copy-btn" type="button" onClick={onCopy}>
        {copied ? copiedLabel : copyLabel}
      </button>
      <pre className="code-block">
        <code className="language-json">
          {entries.length === 0 ? (
            '{\n}'
          ) : (
            <>
              <span>{'{\n'}</span>
              {entries.map(([coordinate, cellColor], index) => (
                <span className="code-block-line" key={coordinate}>
                  <span>{'  '}</span>
                  <button
                    className="diagnostics-coordinate-button"
                    type="button"
                    onClick={() => onCoordinateSelect(coordinate)}
                  >
                    &quot;{coordinate}&quot;
                  </button>
                  <span>
                    : {JSON.stringify(cellColor)}
                    {index < entries.length - 1 ? ',' : ''}
                  </span>
                  {'\n'}
                </span>
              ))}
              <span>{'}'}</span>
            </>
          )}
        </code>
      </pre>
    </div>
  );
}
