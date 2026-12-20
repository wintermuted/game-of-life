import { useId, type JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { BoardNameForm } from '@game-of-life/ui-patterns';
import { ModalDialog } from '../ModalDialog';
import type { BoardPersistence } from './useBoardPersistence';

/**
 * Shows a modal form for renaming a board or naming a fork. Renders nothing
 * while the modal is closed.
 */
export function BoardNameDialog({
  persistence,
}: {
  persistence: Pick<
    BoardPersistence,
    | 'isEditNameModalOpen'
    | 'patternNameDraft'
    | 'setPatternNameDraft'
    | 'nameModalMode'
    | 'closeEditNameModal'
    | 'confirmEditNameModal'
  >;
}): JSX.Element | null {
  const titleId = useId();
  const { t } = useTranslation();
  if (!persistence.isEditNameModalOpen) return null;
  return (
    <ModalDialog labelledBy={titleId} onClose={persistence.closeEditNameModal}>
      <div className="wm-modal-header">
        <h3 id={titleId} className="wm-modal-title">
          {t(
            persistence.nameModalMode === 'fork' ? 'playground.forkTitle' : 'playground.editTitle',
          )}
        </h3>
      </div>
      <BoardNameForm
        name={persistence.patternNameDraft}
        mode={persistence.nameModalMode}
        onNameChange={persistence.setPatternNameDraft}
        onSubmit={persistence.confirmEditNameModal}
        onCancel={persistence.closeEditNameModal}
        autoFocus
      />
    </ModalDialog>
  );
}
