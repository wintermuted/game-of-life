import { useEffect, useState } from 'react';
import { BookOpen, Pause, Play, SkipForward, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RULESETS } from '@game-of-life/core';
import { useCatalogLabels } from '@game-of-life/ui-patterns';
import LandingSimulation from './LandingSimulation';
import { encodeGridToBase64 } from '@game-of-life/util';
import { LANDING_SHOWCASE_PATTERNS } from './landingShowcaseGrid';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

const SHOWCASE_ROTATION_MS = 30_000;

/**
 * Shows a running showcase pattern behind links to play it, and rotates to the
 * next pattern every 30 seconds or when the user asks. A button pauses the
 * board and the rotation, which start paused when the reader has asked the
 * system to reduce motion.
 */
function Landing() {
  const { t } = useTranslation();
  const { rulesetName } = useCatalogLabels();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [pauseChoice, setPauseChoice] = useState<boolean | null>(null);
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const isPaused = pauseChoice ?? prefersReducedMotion;
  const pauseLabel = isPaused ? t('landing.playAnimation') : t('landing.pauseAnimation');
  const showcase = LANDING_SHOWCASE_PATTERNS[showcaseIndex];
  const showcasePattern = encodeGridToBase64(showcase.grid);
  const ruleset = RULESETS.find((candidate) => candidate.id === showcase.rulesetId);
  const rulesetLabel = ruleset
    ? t('rulesetLabel', {
        name:
          ruleset.id === 'standard'
            ? t('landing.standardRulesetName')
            : rulesetName(ruleset.id, ruleset.name),
        classification: ruleset.classification,
      })
    : showcase.rulesetId;

  function showNextPattern() {
    const nextIndex = (showcaseIndex + 1) % LANDING_SHOWCASE_PATTERNS.length;
    setShowcaseIndex(nextIndex);
    setAnnouncement(LANDING_SHOWCASE_PATTERNS[nextIndex].name);
  }

  useEffect(() => {
    if (isPaused) return;

    const timeoutId = window.setTimeout(() => {
      setShowcaseIndex((currentIndex) => (currentIndex + 1) % LANDING_SHOWCASE_PATTERNS.length);
      setAnnouncement('');
    }, SHOWCASE_ROTATION_MS);

    return () => window.clearTimeout(timeoutId);
  }, [showcaseIndex, isPaused]);

  return (
    <section className="landing-page" aria-label={t('landing.title')}>
      <div className="landing-sim-layer">
        <LandingSimulation initialGrid={showcase.grid} isPaused={isPaused} />
      </div>

      <div className="landing-showcase-controls">
        <div className="wm-card landing-pattern-meta">
          <h2 className="landing-pattern-title">
            <Link
              className="landing-pattern-title-link"
              to={`/play?pattern=${encodeURIComponent(showcasePattern)}&mode=play&ruleset=${encodeURIComponent(showcase.rulesetId)}`}
            >
              {showcase.name}
            </Link>
          </h2>
          <div className="landing-pattern-details">
            <Link className="wm-badge wm-badge-neutral" to="/profile?creator=system">
              <User size={12} aria-hidden="true" />
              {t('patternSource.system')}
            </Link>
            <Link
              className="wm-badge wm-badge-neutral"
              to={`/explore?ruleset=${encodeURIComponent(showcase.rulesetId)}`}
            >
              <BookOpen size={12} aria-hidden="true" />
              {rulesetLabel}
            </Link>
          </div>
        </div>
        <div className="landing-showcase-actions">
          <span className="wm-badge wm-badge-neutral landing-pattern-count">
            {t('landing.patternCount', {
              current: showcaseIndex + 1,
              total: LANDING_SHOWCASE_PATTERNS.length,
            })}
          </span>
          <button
            className="wm-btn wm-btn-secondary landing-showcase-button"
            type="button"
            aria-label={pauseLabel}
            title={pauseLabel}
            onClick={() => setPauseChoice(!isPaused)}
          >
            {isPaused ? (
              <Play size={18} aria-hidden="true" />
            ) : (
              <Pause size={18} aria-hidden="true" />
            )}
          </button>
          <button
            className="wm-btn wm-btn-secondary landing-showcase-button"
            type="button"
            aria-label={t('landing.nextPattern')}
            title={t('landing.nextPattern')}
            onClick={showNextPattern}
          >
            <SkipForward size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="wm-sr-only" role="status">
          {announcement}
        </p>
      </div>
    </section>
  );
}

export default Landing;
