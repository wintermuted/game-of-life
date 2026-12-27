import { RankedBarList, StatCard } from '@wintermuted/ui-react';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameStats } from '@game-of-life/core';
import { useFormatters } from '@game-of-life/i18n';

/** The number of cells of one color. */
export interface SimulationColorCount {
  /** The cell color, as a hex string. */
  color: string;
  /** The number of cells. */
  count: number;
}

/** The number of experimental-rule births of one color. */
export interface SimulationBirthCount extends SimulationColorCount {
  /** How many of the births were decided by a tie break. */
  tieBreakCount: number;
}

/** Per-color counts for the current generation, shown as ranked bar lists. */
export interface SimulationDiagnostics {
  /** Live cells per color, in display order. */
  liveColorLeaderboard: readonly SimulationColorCount[];
  /** The count that fills a whole bar in the live cells list. */
  maxLiveColorCount: number;
  /** Overcrowding deaths caused by cells of another color, per color. */
  overcrowdingPressureLeaderboard: readonly SimulationColorCount[];
  /** The count that fills a whole bar in the overcrowding list. */
  maxOvercrowdingPressureCount: number;
  /** Births from experimental rules, per color. */
  experimentalBirthLeaderboard: readonly SimulationBirthCount[];
  /** The count that fills a whole bar in the experimental births list. */
  maxExperimentalBirthCount: number;
  /**
   * Whether any experimental rule is on. When `false`, the experimental
   * births list says the rules are off.
   */
  hasExperimentalRulesEnabled: boolean;
}

/** Props for {@link SimulationMetrics}. */
export interface SimulationMetricsProps {
  /** The current generation number. */
  generation: number;
  /** The live cell, birth and death totals. */
  stats: GameStats;
  /** The per-color counts for the current generation. */
  diagnostics: SimulationDiagnostics;
}

/**
 * Shows a ranked bar list, or its heading and empty message without list
 * semantics when there is nothing to rank.
 */
function RankedMetricList(props: ComponentProps<typeof RankedBarList>): React.JSX.Element {
  if (props.items.length > 0) return <RankedBarList {...props} />;
  // RankedBarList keeps role="list" with no list items when empty, which screen
  // readers announce as an empty list (axe aria-required-children).
  return (
    <div className="wm-ranked-list">
      {props.heading ? <p className="wm-ranked-heading">{props.heading}</p> : null}
      <p className="wm-ranked-empty">{props.empty}</p>
    </div>
  );
}
/**
 * Shows the generation, live cell, birth and death totals, and per-color
 * live cell, overcrowding and experimental birth rankings.
 */
export function SimulationMetrics({
  generation,
  stats,
  diagnostics,
}: SimulationMetricsProps): React.JSX.Element {
  const { t } = useTranslation();
  const { formatNumber } = useFormatters();
  const {
    liveColorLeaderboard,
    maxLiveColorCount,
    overcrowdingPressureLeaderboard,
    maxOvercrowdingPressureCount,
    experimentalBirthLeaderboard,
    maxExperimentalBirthCount,
    hasExperimentalRulesEnabled,
  } = diagnostics;
  return (
    <>
      <div className="diagnostics-stats-grid">
        <StatCard
          variant="compact"
          label={t('diagnostics.generations')}
          value={formatNumber(generation)}
        />
        <StatCard
          variant="compact"
          label={t('diagnostics.liveCells')}
          value={formatNumber(stats.liveCells)}
        />
        <StatCard
          variant="compact"
          label={t('diagnostics.totalBirths')}
          value={formatNumber(stats.births)}
          tone="success"
        />
        <StatCard
          variant="compact"
          label={t('diagnostics.totalDeaths')}
          value={formatNumber(stats.deaths)}
          tone="danger"
        />
      </div>
      <StatCard variant="compact" label={t('diagnostics.liveCellsByColor')}>
        <RankedMetricList
          label={t('diagnostics.liveCellsByColor')}
          maximum={maxLiveColorCount}
          minimumWidthPercent={6}
          empty={t('diagnostics.noLiveCellsByColor')}
          items={liveColorLeaderboard.map(({ color, count }) => ({
            id: color,
            label: <bdi translate="no">{color}</bdi>,
            color,
            value: count,
            valueLabel: t('diagnostics.liveCellsCount', { count }),
          }))}
        />
      </StatCard>
      <StatCard
        variant="compact"
        label={t('diagnostics.generationInteractions')}
        className="diagnostics-stat-card-generation-interactions"
      >
        <RankedMetricList
          label={t('diagnostics.overcrowdingDeathsByOtherColor')}
          heading={t('diagnostics.overcrowdingDeathsByOtherColor')}
          maximum={maxOvercrowdingPressureCount}
          minimumWidthPercent={6}
          empty={t('diagnostics.noOvercrowdingDeathsByOtherColor')}
          items={overcrowdingPressureLeaderboard.map(({ color, count }) => ({
            id: color,
            label: <bdi translate="no">{color}</bdi>,
            color,
            value: count,
            valueLabel: t('diagnostics.overcrowdingDeathsCount', { count }),
          }))}
        />
        <RankedMetricList
          label={t('diagnostics.experimentalBirthsByColor')}
          heading={t('diagnostics.experimentalBirthsByColor')}
          maximum={maxExperimentalBirthCount}
          minimumWidthPercent={6}
          empty={t(
            hasExperimentalRulesEnabled
              ? 'diagnostics.noExperimentalBirthsByColor'
              : 'diagnostics.experimentalRulesDisabled',
          )}
          items={
            hasExperimentalRulesEnabled
              ? experimentalBirthLeaderboard.map(({ color, count, tieBreakCount }) => ({
                  id: color,
                  label: <bdi translate="no">{color}</bdi>,
                  color,
                  value: count,
                  valueLabel:
                    tieBreakCount > 0
                      ? t('diagnostics.experimentalBirthsWithTieBreak', {
                          births: t('diagnostics.experimentalBirthsCount', { count }),
                          tieBreaks: t('diagnostics.tieBreakBirthsCount', {
                            count: tieBreakCount,
                          }),
                        })
                      : t('diagnostics.experimentalBirthsCount', { count }),
                }))
              : []
          }
        />
      </StatCard>
    </>
  );
}
