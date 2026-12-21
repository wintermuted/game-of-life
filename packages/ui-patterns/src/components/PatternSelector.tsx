import { patterns, Pattern, LifeGrid, RULESETS } from '@game-of-life/core';
import PatternPreview from './PatternPreview';
import { DEFAULT_PALETTE_ID, getPaletteById } from '@game-of-life/ui';
import { useCatalogLabels } from '../hooks/useCatalogLabels';

/** Props for {@link PatternSelector}. */
interface Props {
  /**
   * Called when the user picks a pattern, with its grid and its ruleset id,
   * or `undefined` when it uses the standard rules.
   */
  onSelectPattern: (grid: LifeGrid, rulesetId?: string) => void;
  /** Whether picking patterns is disabled. Defaults to `false`. */
  disabled?: boolean;
  /** The id of the palette for previews. Defaults to the default palette. */
  selectedPaletteId?: string;
}

/**
 * Lets the user pick a built-in pattern from a list with previews, categories
 * and rulesets.
 */
function PatternSelector({
  onSelectPattern,
  disabled = false,
  selectedPaletteId = DEFAULT_PALETTE_ID,
}: Props) {
  const palette = getPaletteById(selectedPaletteId);
  const { rulesetName } = useCatalogLabels();

  function formatPatternTitle(name: string) {
    return name
      .toLowerCase()
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  function handlePatternClick(pattern: Pattern) {
    if (!disabled) {
      onSelectPattern(pattern.grid, pattern.rulesetId);
    }
  }

  function getRulesetName(pattern: Pattern): string {
    const rulesetId = pattern.rulesetId ?? 'standard';
    const ruleset = RULESETS.find((candidate) => candidate.id === rulesetId);
    return ruleset ? rulesetName(ruleset.id, ruleset.name) : rulesetId;
  }

  return (
    <ul className="pattern-selector-list">
      {patterns.map((pattern, index) => (
        <li
          key={pattern.name}
          className={`pattern-selector-item${index === patterns.length - 1 ? ' pattern-selector-item-last' : ''}`}
        >
          <button
            className="btn btn-ghost pattern-selector-btn"
            type="button"
            onClick={() => handlePatternClick(pattern)}
            disabled={disabled}
          >
            <PatternPreview grid={pattern.grid} size={60} palette={palette} />
            <div className="pattern-selector-meta">
              <div className="pattern-selector-title">{formatPatternTitle(pattern.name)}</div>
              <span className="badge pattern-selector-badge">{pattern.category}</span>
              <span className="badge pattern-selector-badge">{getRulesetName(pattern)}</span>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

export default PatternSelector;
