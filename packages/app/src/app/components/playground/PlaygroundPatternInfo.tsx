import { Cpu, GitFork, Settings, Tag, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { trackRecentBoard } from '@game-of-life/api';
import { PatternInfoPanel, type PatternInfoItem } from '@game-of-life/ui-patterns';
import type { PlaygroundMetadata } from './usePlaygroundMetadata';
import { isAuthorName } from './playgroundCatalog';

/** Props for {@link PlaygroundPatternInfo}. */
interface Props {
  /** The current pattern's details, links and fork records. */
  metadata: Pick<
    PlaygroundMetadata,
    | 'currentPatternMetadata'
    | 'isSystemPattern'
    | 'isUnsavedDraftBoard'
    | 'authorProfileHref'
    | 'patternCreatorLabel'
    | 'infoAuthorValue'
    | 'categoryExploreHref'
    | 'patternCategoryLabel'
    | 'infoCategoryValue'
    | 'rulesetExploreHref'
    | 'activeRulesetName'
    | 'patternForks'
    | 'forkedByRecords'
    | 'getBoardHref'
    | 'forkOrigin'
    | 'forkParentHref'
    | 'infoDescriptionValue'
    | 'infoTags'
    | 'getInfoTagExploreHref'
  >;
  /**
   * Called when the user asks to edit the pattern's details. Not offered for
   * system patterns.
   */
  onEdit: () => void;
  /** Called when the user clicks the fork count. */
  onViewForks: () => void;
}

/**
 * Shows the current pattern's description, tags, author, category, ruleset,
 * forks and fork origin, with links to explore related boards.
 */
export function PlaygroundPatternInfo({ metadata, onEdit, onViewForks }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const {
    currentPatternMetadata,
    isSystemPattern,
    isUnsavedDraftBoard,
    authorProfileHref,
    patternCreatorLabel,
    infoAuthorValue,
    categoryExploreHref,
    patternCategoryLabel,
    infoCategoryValue,
    rulesetExploreHref,
    activeRulesetName,
    patternForks,
    forkedByRecords,
    getBoardHref,
    forkOrigin,
    forkParentHref,
    infoDescriptionValue,
    infoTags,
    getInfoTagExploreHref,
  } = metadata;
  const authorTranslate = isAuthorName(currentPatternMetadata, isUnsavedDraftBoard)
    ? 'no'
    : undefined;
  const items: PatternInfoItem[] = [
    {
      id: 'author',
      icon: currentPatternMetadata?.source === 'system' ? <Cpu size={12} /> : <User size={12} />,
      label: t('playground.infoAuthorLabel'),
      value:
        authorProfileHref && patternCreatorLabel ? (
          <Link className="play-about-meta-value-link" to={authorProfileHref}>
            <bdi translate={authorTranslate}>{patternCreatorLabel}</bdi>
          </Link>
        ) : (
          <span className="play-about-meta-value">
            <bdi translate={authorTranslate}>{infoAuthorValue}</bdi>
          </span>
        ),
    },
    {
      id: 'category',
      icon: <Tag size={12} />,
      label: t('playground.infoCategoryLabel'),
      value:
        categoryExploreHref && patternCategoryLabel ? (
          <Link className="play-about-meta-value-link" to={categoryExploreHref}>
            {patternCategoryLabel}
          </Link>
        ) : (
          <span className="play-about-meta-value">{infoCategoryValue}</span>
        ),
    },
    {
      id: 'ruleset',
      icon: <Settings size={12} />,
      label: t('diagnostics.rulesetLabel'),
      value: (
        <Link className="play-about-meta-value-link" to={rulesetExploreHref}>
          {activeRulesetName}
        </Link>
      ),
    },
  ];
  if (!isUnsavedDraftBoard || isSystemPattern) {
    items.push({
      id: 'forks',
      icon: <GitFork size={12} />,
      label: t('playground.infoForksMetaLabel'),
      value: (
        <button
          className="play-about-forks-count"
          type="button"
          onClick={onViewForks}
          aria-label={t('playground.infoForksLabel', { count: patternForks })}
          title={t('playground.viewForks')}
        >
          {patternForks}
        </button>
      ),
      details:
        forkedByRecords.length > 0 ? (
          // DEDUPLICATE-LATER: BoardPopularityList provides the full fork-record presentation.
          <ul className="play-about-forks-list" aria-label={t('playground.infoForksMetaLabel')}>
            {forkedByRecords.map((entry) => (
              <li key={entry.boardId}>
                <Link
                  className="play-about-fork-link"
                  to={getBoardHref(entry.boardHash, entry.boardId)}
                  onClick={() => trackRecentBoard(entry.boardHash, entry.pattern, entry.boardId)}
                >
                  <span>
                    <bdi translate="no">{entry.pattern}</bdi>
                  </span>
                  <span>
                    <bdi translate="no">{entry.forker}</bdi>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null,
    });
  }
  if (forkOrigin && forkParentHref) {
    items.push({
      id: 'origin',
      icon: <GitFork size={12} />,
      label: t('playground.infoForkedFromLabel'),
      value: (
        <Link className="play-about-meta-value-link" to={forkParentHref}>
          <bdi translate="no">{forkOrigin.parentTitle}</bdi>
        </Link>
      ),
    });
  }
  return (
    <PatternInfoPanel
      description={infoDescriptionValue}
      tags={infoTags.map((label) => ({ label, href: getInfoTagExploreHref(label) }))}
      referenceUrl={currentPatternMetadata?.referenceUrl}
      items={items}
      onEdit={isSystemPattern ? undefined : onEdit}
      renderLink={({ href, ...props }) => <Link to={href} {...props} />}
    />
  );
}
