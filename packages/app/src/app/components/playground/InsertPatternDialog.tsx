import { PatternSelector } from '@game-of-life/ui-patterns';
import { useTranslation } from 'react-i18next';
import type * as React from 'react';
import { ModalDialog } from '../ModalDialog';
import type { StampEditing } from './useStampEditing';
import type { BoardPresentation } from './useBoardPresentation';

/**
 * Lets the user pick a system pattern to insert at the coordinate they
 * chose from the board's context menu. Shows nothing until one is chosen.
 */
export function InsertPatternDialog(props: {
  stamp: Pick<
    StampEditing,
    'contextInsertCoordinate' | 'closeInsertPatternModal' | 'handleInsertSystemPattern'
  >;
  presentation: Pick<BoardPresentation, 'selectedPaletteId'>;
}): React.JSX.Element {
  const { contextInsertCoordinate, closeInsertPatternModal, handleInsertSystemPattern } =
    props.stamp;
  const { selectedPaletteId } = props.presentation;
  const { t } = useTranslation();
  return (
    <>
      {contextInsertCoordinate && (
        <ModalDialog labelledBy="insert-pattern-modal-title" onClose={closeInsertPatternModal}>
          <div className="wm-modal-header">
            <h3 id="insert-pattern-modal-title" className="wm-modal-title">
              {t('playground.insertSystemPattern')}
            </h3>
          </div>
          <div className="wm-modal-body">
            <PatternSelector
              onSelectPattern={handleInsertSystemPattern}
              selectedPaletteId={selectedPaletteId}
            />
          </div>
          <div className="wm-modal-footer">
            <button
              className="btn btn-secondary btn-outline"
              type="button"
              onClick={closeInsertPatternModal}
            >
              {t('dialogs.cancel')}
            </button>
          </div>
        </ModalDialog>
      )}
    </>
  );
}
