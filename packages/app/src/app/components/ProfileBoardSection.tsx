import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation, Trans } from 'react-i18next';
import { Cpu, Star, User } from 'lucide-react';
import { LifeGrid } from '@game-of-life/core';
import { DEFAULT_PALETTE_ID, getPaletteById } from '@game-of-life/ui';
import { PatternPreview, PatternGallerySection } from '@game-of-life/ui-patterns';
import { encodeGridToBase64 } from '@game-of-life/util';

/** A board shown in a profile gallery section. */
export interface BoardGalleryItem {
  /** The unique item ID, used as the React key. */
  id: string;
  /** The board's display name. */
  title: string;
  /** The board's grid as Base64, used in the `pattern` URL parameter. */
  hash: string;
  /** The saved board ID. When omitted, the board is identified by `hash`. */
  boardId?: string;
  /** The board's live cells. */
  grid: LifeGrid;
  /** The localized time the board was saved, opened or starred. */
  updatedLabel: string;
  /** Where the board comes from: the pattern library or the user. */
  source: 'system' | 'user';
  /** The title of the board this one was forked from, if it is a fork. */
  forkOriginTitle?: string;
}

/** Props for {@link ProfileBoardSection}. */
interface Props {
  /** The section heading. */
  title: string;
  /** The boards to show, in display order. */
  boards: BoardGalleryItem[];
  /** The text shown when `boards` is empty. When omitted, none is shown. */
  emptyMessage?: string;
  /**
   * The section's element ID. `favorites` adds unstar buttons and `myBoards`
   * adds a create-board link to the empty state, on the user's own profile.
   */
  sectionId?: string;
  /** The icon shown next to the heading. */
  icon?: ReactNode;
  /** How to show the boards: as cards or as table rows. */
  sectionViewMode: 'cards' | 'table';
  /** Whether the profile belongs to the current user. */
  isOwnProfile: boolean;
  /** The profile owner's name, shown on boards they made. */
  viewedUserName: string;
  /** Called when the user unstars a board, with that board. */
  handleToggleStar: (board: BoardGalleryItem) => void;
  /** Called when the user opens a board, with its hash, ID and title. */
  handleOpenBoard: (hash: string, boardId: string | undefined, title: string) => void;
}

/**
 * Returns the playground URL for a board.
 *
 * @param hash - The board's grid encoded as Base64.
 * @param boardId - The saved board ID. Omitted from the URL when left out or
 *   equal to `hash`.
 */
function getBoardHref(hash: string, boardId?: string): string {
  const params = new URLSearchParams();
  params.set('pattern', hash);
  if (boardId && boardId !== hash) {
    params.set('board', boardId);
  }
  return `/play?${params.toString()}`;
}

/** Returns the number of live cells in a grid. */
function getLiveCellCount(grid: LifeGrid): number {
  return Object.keys(grid).length;
}

/** Shows a titled section of profile boards as cards or a table. */
export default function ProfileBoardSection({
  title,
  boards,
  emptyMessage,
  sectionId,
  icon,
  sectionViewMode,
  isOwnProfile,
  viewedUserName,
  handleToggleStar,
  handleOpenBoard,
}: Props): React.JSX.Element {
  // DEDUPLICATE-LATER: PatternCard and PatternSourceBadge now live in ui-patterns.
  const { t } = useTranslation();
  const previewPalette = getPaletteById(DEFAULT_PALETTE_ID);
  const emptyBoardHash = encodeGridToBase64({});

  function getBoardDetailLabel(board: BoardGalleryItem): ReactNode {
    if (board.forkOriginTitle) {
      return (
        <Trans
          i18nKey="profile.tableOriginFork"
          values={{ name: board.forkOriginTitle }}
          components={{ value: <bdi translate="no" /> }}
        />
      );
    }

    if (board.source === 'user') {
      return t('profile.tableOriginMine');
    }

    return t('profile.tableOriginLibrary');
  }

  const showUnstarAction = sectionId === 'favorites' && isOwnProfile;
  const showCreateEmptyBoardAction = sectionId === 'myBoards' && isOwnProfile;

  return (
    <PatternGallerySection id={sectionId} title={title} count={boards.length} icon={icon}>
      {boards.length > 0 ? (
        sectionViewMode === 'cards' ? (
          <div className="profile-boards-grid">
            {boards.map((board) => (
              <article key={board.id} className="card card-body profile-board-card">
                <Link
                  className="profile-card-board-link profile-board-preview"
                  to={getBoardHref(board.hash, board.boardId)}
                  onClick={() => handleOpenBoard(board.hash, board.boardId, board.title)}
                  aria-hidden="true"
                  tabIndex={-1}
                >
                  <PatternPreview grid={board.grid} size={88} palette={previewPalette} />
                </Link>
                <div className="profile-board-meta">
                  <div className="profile-board-meta-title-row">
                    <h3>
                      <Link
                        className="profile-card-board-link profile-card-board-title-link"
                        to={getBoardHref(board.hash, board.boardId)}
                        onClick={() => handleOpenBoard(board.hash, board.boardId, board.title)}
                      >
                        <bdi translate="no">{board.title}</bdi>
                      </Link>
                    </h3>
                    <span className="wm-badge wm-badge-neutral">
                      <span className="pattern-source-badge-content">
                        {board.source === 'system' ? (
                          <Cpu size={11} aria-hidden="true" />
                        ) : (
                          <User size={11} aria-hidden="true" />
                        )}
                        <span>
                          {board.source === 'system'
                            ? t('patternSource.system')
                            : t('patternSource.user')}
                        </span>
                      </span>
                    </span>
                  </div>
                  <p>{board.updatedLabel}</p>
                  {board.forkOriginTitle ? (
                    <p className="profile-board-owner-line">
                      <Trans
                        i18nKey="profile.forkedFrom"
                        values={{ name: board.forkOriginTitle }}
                        components={{ value: <bdi translate="no" /> }}
                      />
                    </p>
                  ) : null}
                  {board.source === 'user' && !board.forkOriginTitle ? (
                    <p className="profile-board-owner-line">
                      <Trans
                        i18nKey="patternSource.byUser"
                        values={{ name: viewedUserName }}
                        components={{ value: <bdi translate="no" /> }}
                      />
                    </p>
                  ) : null}
                </div>
                <p className="profile-board-stats">
                  {t('profile.liveCells', { count: getLiveCellCount(board.grid) })}
                </p>
                {showUnstarAction ? (
                  <div className="profile-board-actions-row">
                    <button
                      className="btn btn-sm btn-secondary-neutral"
                      type="button"
                      onClick={() => handleToggleStar(board)}
                    >
                      <Star size={13} aria-hidden="true" fill="currentColor" />
                      <span>{t('profile.removeStar')}</span>
                    </button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="profile-boards-table-wrap">
            <table className="profile-boards-table">
              <thead>
                <tr>
                  <th>{t('profile.tableBoard')}</th>
                  <th>{t('explore.tableSource')}</th>
                  <th>{t('profile.tableDetails')}</th>
                  <th>{t('profile.tableUpdated')}</th>
                  <th>{t('profile.tableLiveCells')}</th>
                  <th>{t('explore.tableActions')}</th>
                </tr>
              </thead>
              <tbody>
                {boards.map((board) => (
                  <tr key={board.id}>
                    <td>
                      <Link
                        className="profile-table-board-link"
                        to={getBoardHref(board.hash, board.boardId)}
                        onClick={() => handleOpenBoard(board.hash, board.boardId, board.title)}
                      >
                        <div className="profile-table-board-cell">
                          <PatternPreview grid={board.grid} size={48} palette={previewPalette} />
                          <span>
                            <bdi translate="no">{board.title}</bdi>
                          </span>
                        </div>
                      </Link>
                    </td>
                    <td>
                      <span className="wm-badge wm-badge-neutral">
                        <span className="pattern-source-badge-content">
                          {board.source === 'system' ? (
                            <Cpu size={11} aria-hidden="true" />
                          ) : (
                            <User size={11} aria-hidden="true" />
                          )}
                          <span>
                            {board.source === 'system'
                              ? t('patternSource.system')
                              : t('patternSource.user')}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td>{getBoardDetailLabel(board)}</td>
                    <td>{board.updatedLabel}</td>
                    <td>{getLiveCellCount(board.grid)}</td>
                    <td>
                      <div className="profile-board-actions-row">
                        <Link
                          className="btn btn-sm btn-secondary-neutral"
                          to={getBoardHref(board.hash, board.boardId)}
                          onClick={() => handleOpenBoard(board.hash, board.boardId, board.title)}
                        >
                          {t('profile.openBoard')}
                        </Link>
                        {showUnstarAction ? (
                          <button
                            className="btn btn-sm btn-secondary-neutral"
                            type="button"
                            onClick={() => handleToggleStar(board)}
                          >
                            <Star size={13} aria-hidden="true" fill="currentColor" />
                            <span>{t('profile.removeStar')}</span>
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : emptyMessage ? (
        <div className="profile-empty-state">
          <p className="profile-persistence-note">{emptyMessage}</p>
          {showCreateEmptyBoardAction ? (
            <Link
              className="btn btn-sm btn-secondary-neutral"
              to={getBoardHref(emptyBoardHash)}
              onClick={() =>
                handleOpenBoard(emptyBoardHash, undefined, t('profile.emptyBoardTitle'))
              }
            >
              {t('profile.createEmptyBoard')}
            </Link>
          ) : null}
        </div>
      ) : null}
    </PatternGallerySection>
  );
}
