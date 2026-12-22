import { useTranslation } from 'react-i18next';
import { useFormatters } from '@game-of-life/i18n';
import { parseCoordinateKey } from './boardGeometry';
import type { CursorAnnouncement } from './useBoardCursor';

/** Props for {@link BoardDescription}. */
interface Props {
  /** The prefix of the ids the board's `aria-describedby` lists; see {@link getDescriptionIds}. */
  id: string;
  /** The number of generations played. */
  generation: number;
  /** The number of live cells. */
  liveCellCount: number;
  /** The cell the keyboard cursor is on, or starts on, as an `"x,y"` key. */
  cursorCoordinate: string;
  /** Whether the cursor's cell is live. */
  isCursorCellAlive: boolean;
  /** The cell to announce after the cursor moves or changes the board, or `null`. */
  announcement: CursorAnnouncement | null;
}

/** Returns the `aria-describedby` value for a board described by a {@link BoardDescription}. */
export function getDescriptionIds(id: string): string {
  return `${id}-summary ${id}-cursor ${id}-keys`;
}

/**
 * Shows screen-reader-only text for the board: a summary of the generation, live cells and
 * cursor cell, the keys it supports, and the cursor's cell after each keyboard move or change.
 */
export default function BoardDescription({
  id,
  generation,
  liveCellCount,
  cursorCoordinate,
  isCursorCellAlive,
  announcement,
}: Props): React.JSX.Element {
  const { t } = useTranslation();
  const { formatNumber } = useFormatters();

  function describeCell(coordinate: string, isAlive: boolean): string {
    const parsed = parseCoordinateKey(coordinate);
    const values = { x: formatNumber(parsed?.x ?? 0), y: formatNumber(parsed?.y ?? 0) };

    return isAlive ? t('controls.cursorCellLive', values) : t('controls.cursorCellEmpty', values);
  }

  return (
    <>
      <div className="wm-sr-only">
        <span id={`${id}-summary`}>
          {t('controls.boardSummary', { count: liveCellCount, generation })}
        </span>
        <span id={`${id}-cursor`}>{describeCell(cursorCoordinate, isCursorCellAlive)}</span>
        <span id={`${id}-keys`}>{t('controls.boardKeys')}</span>
      </div>
      <div className="wm-sr-only" role="status">
        {announcement && describeCell(announcement.coordinate, announcement.isAlive)}
      </div>
    </>
  );
}
