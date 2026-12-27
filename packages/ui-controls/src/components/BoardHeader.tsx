import { ChevronDown, GitFork, Pencil, Save, SaveAll, Star } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useDetailsMenu } from '@game-of-life/ui';
import type * as React from 'react';
/** Props for {@link BoardHeader}. */
export interface BoardHeaderProps {
  /** Whether the board is being edited. Hides the "forked from" badge. */
  isEditMode: boolean;
  /**
   * Whether the board is a built-in pattern. Hides the rename and save
   * actions and shows the forks button.
   */
  isSystemPattern: boolean;
  /** The title of the board this one was forked from. No badge when omitted. */
  forkOriginTitle?: string;
  /**
   * Whether the board is a draft that has never been saved. Shows a single
   * save button that calls `onSaveDraft`, and hides the star button.
   */
  isUnsavedDraftBoard: boolean;
  /** Whether to show the notice that the editable board is not saved yet. */
  isUnsavedEditableBoard: boolean;
  /** The board title shown in the heading. */
  title: string;
  /** The number of stars the board has. */
  stars: number;
  /** The number of forks the board has, shown for built-in patterns. */
  forks: number;
  /** Whether the current user has starred the board. */
  starred: boolean;
  /** Whether the save actions are enabled. */
  canSave: boolean;
  /** Called when the user clicks the rename button or picks "Save as". */
  onRename: () => void;
  /** Called when the user saves a board that has been saved before. */
  onSave: () => void;
  /** Called when the user saves an unsaved draft board. */
  onSaveDraft: () => void;
  /** Called when the user stars or unstars the board. */
  onToggleStar: () => void;
  /** Called when the user clicks the forks button. */
  onViewForks: () => void;
}

/** Shows a board's title with its star, fork, rename and save actions. */
export function BoardHeader(props: BoardHeaderProps): React.JSX.Element {
  const {
    isEditMode,
    isSystemPattern,
    forkOriginTitle,
    isUnsavedDraftBoard,
    isUnsavedEditableBoard,
    title: headerTitle,
    stars: patternStars,
    forks: patternForks,
    starred: isStarredByCurrentUser,
    onRename: openEditNameModal,
    onSave,
    onSaveDraft,
    onToggleStar: toggleCurrentPatternStar,
    onViewForks,
    canSave: canSaveTemplate,
  } = props;
  const { t } = useTranslation();
  const saveMenu = useDetailsMenu();
  function runMenuAction(event: React.MouseEvent<HTMLButtonElement>, action: () => void): void {
    event.currentTarget.closest('details')?.removeAttribute('open');
    action();
  }
  return (
    <div className="playground-header">
      <div className="playground-header-title-row">
        <div className="playground-header-title-block">
          <div className="playground-header-title-wrap">
            <h3 className="playground-header-title">
              <span className="playground-header-title-text">
                <bdi translate="no">{headerTitle}</bdi>
              </span>
            </h3>
            {!isSystemPattern ? (
              <button
                className="playground-header-title-edit-btn"
                type="button"
                onClick={openEditNameModal}
                aria-label={t('playground.editTitle')}
                title={t('playground.editTitle')}
              >
                <Pencil size={13} aria-hidden="true" />
              </button>
            ) : null}
            {!isEditMode && !isUnsavedDraftBoard && forkOriginTitle ? (
              <div
                className="playground-header-meta-row"
                aria-label={t('playground.patternMetadata')}
              >
                <span className="wm-badge wm-badge-neutral playground-header-meta-badge">
                  <Trans
                    i18nKey="playground.forkedFrom"
                    values={{ name: forkOriginTitle }}
                    components={{ value: <bdi translate="no" /> }}
                  />
                </span>
              </div>
            ) : null}
          </div>
        </div>
        {isUnsavedEditableBoard ? (
          <div className="playground-header-unsaved-note-row">
            <span className="playground-header-unsaved-note">
              {t('playground.unsavedEmptyBoardNotice')}
            </span>
          </div>
        ) : null}
        <div className="playground-header-actions">
          {!isUnsavedDraftBoard || isSystemPattern ? (
            <>
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={toggleCurrentPatternStar}
                aria-pressed={isStarredByCurrentUser}
                title={isStarredByCurrentUser ? t('explore.favorited') : t('explore.favorite')}
              >
                <Star
                  size={12}
                  fill={isStarredByCurrentUser ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                <span>{t('playground.infoStarsLabel', { count: patternStars })}</span>
              </button>
              {isSystemPattern ? (
                <button
                  className="btn btn-sm btn-secondary-neutral"
                  type="button"
                  onClick={onViewForks}
                  title={t('playground.viewForks')}
                >
                  <GitFork size={12} aria-hidden="true" />
                  <span>{t('playground.infoForksLabel', { count: patternForks })}</span>
                </button>
              ) : null}
            </>
          ) : null}
          {!isSystemPattern ? (
            isUnsavedDraftBoard ? (
              <button
                className="btn btn-sm btn-primary"
                type="button"
                onClick={onSaveDraft}
                aria-label={t('playground.save')}
                title={t('playground.save')}
              >
                <Save size={12} />
                <span>{t('playground.save')}</span>
              </button>
            ) : (
              <div
                className="playground-save-compound"
                role="group"
                aria-label={t('playground.save')}
              >
                <button
                  className="btn btn-sm btn-secondary-neutral"
                  type="button"
                  onClick={onSave}
                  aria-label={t('playground.save')}
                  title={t('playground.save')}
                  disabled={!canSaveTemplate}
                >
                  <Save size={12} />
                  <span>{t('playground.save')}</span>
                </button>
                <details className="playground-save-menu" {...saveMenu}>
                  <summary
                    className="playground-save-menu-trigger"
                    aria-label={t('playground.saveOptions')}
                    title={t('playground.saveOptions')}
                  >
                    <ChevronDown size={12} aria-hidden="true" />
                  </summary>
                  <div
                    className="playground-save-menu-panel"
                    role="menu"
                    aria-label={t('playground.saveOptions')}
                  >
                    <button
                      className="playground-save-menu-item"
                      type="button"
                      role="menuitem"
                      onClick={(event) => runMenuAction(event, onSave)}
                      disabled={!canSaveTemplate}
                    >
                      <Save size={12} aria-hidden="true" />
                      <span>{t('playground.save')}</span>
                    </button>
                    <button
                      className="playground-save-menu-item"
                      type="button"
                      role="menuitem"
                      onClick={(event) => runMenuAction(event, openEditNameModal)}
                    >
                      <SaveAll size={12} aria-hidden="true" />
                      <span>{t('playground.saveAs')}</span>
                    </button>
                  </div>
                </details>
              </div>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
