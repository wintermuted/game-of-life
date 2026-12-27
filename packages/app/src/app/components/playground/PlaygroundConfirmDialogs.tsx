import { Trans, useTranslation } from 'react-i18next';
import type * as React from 'react';
import { ModalDialog } from '../ModalDialog';
import type { PlaygroundMetadata } from './usePlaygroundMetadata';
import type { PlaygroundRulesActions } from './usePlaygroundRules';
import type { BoardSocial } from './useBoardSocial';
import type { BoardTransitions } from './useBoardTransitions';

/**
 * Shows whichever playground confirmation is open: resetting the board,
 * removing a star from the current pattern, or unlocking the rules.
 */
export function PlaygroundConfirmDialogs(props: {
  metadata: Pick<PlaygroundMetadata, 'headerTitle'>;
  ruleActions: Pick<
    PlaygroundRulesActions,
    'isUnlockRulesModalOpen' | 'closeUnlockRulesModal' | 'confirmUnlockRules'
  >;
  social: Pick<
    BoardSocial,
    | 'isRemoveStarConfirmModalOpen'
    | 'cancelRemoveCurrentPatternStar'
    | 'confirmRemoveCurrentPatternStar'
  >;
  transitions: Pick<
    BoardTransitions,
    'isResetModalOpen' | 'confirmResetBoard' | 'cancelResetBoard'
  >;
}): React.JSX.Element {
  const { headerTitle } = props.metadata;
  const { isUnlockRulesModalOpen, closeUnlockRulesModal, confirmUnlockRules } = props.ruleActions;
  const {
    isRemoveStarConfirmModalOpen,
    cancelRemoveCurrentPatternStar,
    confirmRemoveCurrentPatternStar,
  } = props.social;
  const { isResetModalOpen, confirmResetBoard, cancelResetBoard } = props.transitions;
  const { t } = useTranslation();
  return (
    <>
      {isResetModalOpen && (
        <ModalDialog labelledBy="reset-modal-title" onClose={cancelResetBoard}>
          <div className="wm-modal-header">
            <h3 id="reset-modal-title" className="wm-modal-title">
              {t('dialogs.confirmReset')}
            </h3>
          </div>
          <div className="wm-modal-body">
            <p>{t('dialogs.resetMessage')}</p>
          </div>
          <div className="wm-modal-footer">
            <button
              className="btn btn-secondary btn-outline"
              type="button"
              onClick={cancelResetBoard}
            >
              {t('dialogs.cancel')}
            </button>
            <button className="btn btn-danger" type="button" onClick={confirmResetBoard}>
              {t('dialogs.yesReset')}
            </button>
          </div>
        </ModalDialog>
      )}
      {isRemoveStarConfirmModalOpen && (
        <ModalDialog labelledBy="remove-star-modal-title" onClose={cancelRemoveCurrentPatternStar}>
          <div className="wm-modal-header">
            <h3 id="remove-star-modal-title" className="wm-modal-title">
              {t('playground.removeStarConfirmTitle')}
            </h3>
          </div>
          <div className="wm-modal-body">
            <p>
              <Trans
                i18nKey="playground.removeStarConfirmMessage"
                values={{ name: headerTitle }}
                components={{ value: <bdi translate="no" /> }}
              />
            </p>
          </div>
          <div className="wm-modal-footer">
            <button
              className="btn btn-secondary btn-outline"
              type="button"
              onClick={cancelRemoveCurrentPatternStar}
            >
              {t('dialogs.cancel')}
            </button>
            <button
              className="btn btn-danger"
              type="button"
              onClick={confirmRemoveCurrentPatternStar}
            >
              {t('playground.removeStarConfirmAction')}
            </button>
          </div>
        </ModalDialog>
      )}
      {isUnlockRulesModalOpen && (
        <ModalDialog labelledBy="unlock-rules-modal-title" onClose={closeUnlockRulesModal}>
          <div className="wm-modal-header">
            <h3 id="unlock-rules-modal-title" className="wm-modal-title">
              {t('rules.unlockConfirmTitle')}
            </h3>
          </div>
          <div className="wm-modal-body">
            <p>{t('rules.unlockConfirmMessage')}</p>
          </div>
          <div className="wm-modal-footer">
            <button
              className="btn btn-secondary btn-outline"
              type="button"
              onClick={closeUnlockRulesModal}
            >
              {t('dialogs.cancel')}
            </button>
            <button className="btn btn-primary" type="button" onClick={confirmUnlockRules}>
              {t('rules.unlockConfirmAction')}
            </button>
          </div>
        </ModalDialog>
      )}
    </>
  );
}
