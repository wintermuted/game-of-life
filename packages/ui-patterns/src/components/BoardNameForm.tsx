import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

/** Props for {@link BoardNameForm}. */
export interface BoardNameFormProps {
  /** The name in the input. */
  name: string;
  /**
   * What the form is for, which sets the submit button text.
   *
   * - `rename`: saves the board under the new name.
   * - `fork`: creates a fork with the name.
   */
  mode: 'rename' | 'fork';
  /** Called when the user edits the name, with the new text. */
  onNameChange: (name: string) => void;
  /** Called when the user submits the form. */
  onSubmit: () => void;
  /** Called when the user clicks cancel. */
  onCancel: () => void;
  /** Whether to focus the name input on mount. Defaults to `false`. */
  autoFocus?: boolean;
}

/**
 * Lets the user name a board when renaming or forking it, as a modal body and
 * footer.
 */
export function BoardNameForm({
  name,
  mode,
  onNameChange,
  onSubmit,
  onCancel,
  autoFocus = false,
}: BoardNameFormProps): ReactElement {
  const inputId = useId();
  const formId = useId();
  const { t } = useTranslation();
  return (
    <>
      <form
        id={formId}
        className="wm-modal-body"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <label htmlFor={inputId} className="wm-input-label">
          {t('playground.patternName')}
        </label>
        <input
          id={inputId}
          className="wm-input"
          type="text"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          autoFocus={autoFocus}
        />
      </form>
      <div className="wm-modal-footer">
        <button className="btn btn-secondary btn-outline" type="button" onClick={onCancel}>
          {t('dialogs.cancel')}
        </button>
        <button className="btn btn-primary" type="submit" form={formId}>
          {t(mode === 'fork' ? 'playground.createFork' : 'playground.save')}
        </button>
      </div>
    </>
  );
}
