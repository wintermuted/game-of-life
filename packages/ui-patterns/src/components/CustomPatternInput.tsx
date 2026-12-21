import { useState } from 'react';
import { CoordinateParseError, parseCoordinates, LifeGrid } from '@game-of-life/core';
import { useTranslation } from 'react-i18next';

const EXAMPLE_JSON = '{ "1,0": true, "0,1": true }';
const EXAMPLE_SPACE_SEPARATED = '1 0 0 1 1 1';
const EXAMPLE_LINE_SEPARATED = '1 0\n0 1\n1 1';

/** Props for {@link CustomPatternInput}. */
interface Props {
  /** Called when the user loads a pattern that parses, with its grid. */
  onLoadPattern: (grid: LifeGrid) => void;
  /** Whether the input and load button are disabled. Defaults to `false`. */
  disabled?: boolean;
}

/**
 * Lets the user paste live cell coordinates as JSON or number pairs and load
 * them as a pattern, with examples of the supported formats.
 *
 * Shows the parse error when the text isn't valid, and clears the text after
 * a successful load.
 */
function CustomPatternInput({ onLoadPattern, disabled = false }: Props) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<CoordinateParseError | 'unknown' | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const { t } = useTranslation();

  function handleLoad() {
    setError(null);
    try {
      const grid = parseCoordinates(input);
      onLoadPattern(grid);
      setInput('');
    } catch (e) {
      setError(e instanceof CoordinateParseError ? e : 'unknown');
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setInput(e.target.value);
    if (error) setError(null);
  }

  return (
    <div>
      <textarea
        className="form-control"
        rows={4}
        placeholder={t('patterns.placeholder')}
        value={input}
        onChange={handleInputChange}
        disabled={disabled}
        style={{
          width: '100%',
          resize: 'vertical',
          marginBottom: '0.25rem',
          boxSizing: 'border-box',
        }}
      />

      {error && (
        <div className="feedback feedback-error" style={{ marginBottom: '0.75rem' }} role="alert">
          {error === 'unknown'
            ? t('patterns.parseError')
            : t(`patterns.errors.${error.code}`, { detail: error.detail })}
        </div>
      )}

      <button
        className="btn btn-primary-neutral"
        type="button"
        onClick={handleLoad}
        disabled={disabled || !input.trim()}
        style={{ width: '100%', marginBottom: '0.5rem' }}
      >
        {t('patterns.loadCustom')}
      </button>

      <button
        type="button"
        className="btn btn-expand"
        aria-expanded={showHelp}
        onClick={() => setShowHelp(!showHelp)}
      >
        {showHelp ? t('patterns.hideExamples') : t('patterns.showExamples')}
      </button>

      {showHelp && (
        <div
          style={{
            marginBottom: '0.75rem',
            padding: '0.75rem',
            background: 'var(--wm-color-surface-raised)',
            borderRadius: 'var(--wm-radius-sm)',
            fontSize: '0.8rem',
          }}
        >
          <strong>{t('patterns.supportedFormats')}</strong>
          <div
            style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
          >
            <div>
              <div style={{ marginBottom: '0.2rem', color: 'var(--wm-color-text-muted)' }}>
                {t('patterns.formatJson')}
              </div>
              <code>{EXAMPLE_JSON}</code>
            </div>
            <div>
              <div style={{ marginBottom: '0.2rem', color: 'var(--wm-color-text-muted)' }}>
                {t('patterns.formatSpaceSeparated')}
              </div>
              <code>{EXAMPLE_SPACE_SEPARATED}</code>
            </div>
            <div>
              <div style={{ marginBottom: '0.2rem', color: 'var(--wm-color-text-muted)' }}>
                {t('patterns.formatLineSeparated')}
              </div>
              <pre style={{ margin: 0, fontSize: '0.75rem' }}>{EXAMPLE_LINE_SEPARATED}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CustomPatternInput;
