import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { ForkOriginRecord } from '@game-of-life/api';
import { isAuthorName } from './playgroundCatalog';
import type { PlayPatternMetadata } from './playgroundTypes';

/** Props for {@link PatternDescription}. */
interface PatternDescriptionProps {
  /** The board's catalog details, if it matches a known pattern or fork. */
  pattern: PlayPatternMetadata | undefined;
  /** The description saved with the board, or `null` when it has none. */
  savedDescription: string | null;
  /** Whether the board is a draft that has never been saved. */
  isUnsavedDraftBoard: boolean;
  /** The board's category label. */
  category: string;
  /** The board's author: a person's name, or a label such as "System". */
  author: string;
  /** Where the board was forked from, or `null` if it isn't a fork. */
  forkOrigin: ForkOriginRecord | null;
}

/**
 * Shows a board's description: the one saved with it or its pattern's, or else who made it and
 * what it was forked from, with each name isolated so it reads as typed in right-to-left text.
 */
export function PatternDescription({
  pattern,
  savedDescription,
  isUnsavedDraftBoard,
  category,
  author,
  forkOrigin,
}: PatternDescriptionProps): ReactNode {
  const { t } = useTranslation();
  const written = savedDescription || pattern?.description;
  if (written) return written;
  const createdBy = (
    <Trans
      i18nKey="playground.infoDescriptionUser"
      values={{ category, creator: author }}
      components={{
        value: <bdi translate={isAuthorName(pattern, isUnsavedDraftBoard) ? 'no' : undefined} />,
      }}
    />
  );
  if (isUnsavedDraftBoard || !pattern || (pattern.source !== 'system' && !pattern.creatorName)) {
    return createdBy;
  }
  const base =
    pattern.source === 'system' ? t('playground.infoDescriptionSystem', { category }) : createdBy;
  if (!forkOrigin) return base;
  return (
    <>
      {base}{' '}
      <Trans
        i18nKey="playground.infoDescriptionForked"
        values={{ name: forkOrigin.parentTitle }}
        components={{ value: <bdi translate="no" /> }}
      />
    </>
  );
}
