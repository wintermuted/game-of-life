import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { vi } from 'vitest';
import { ModalDialog } from './ModalDialog';

function Harness({ onClose }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  const close = () => {
    onClose?.();
    setOpen(false);
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {open && (
        <ModalDialog labelledBy="harness-title" onClose={close}>
          <h3 id="harness-title">Harness dialog</h3>
          <p>Body text</p>
          <button type="button" onClick={close}>
            Cancel
          </button>
        </ModalDialog>
      )}
    </>
  );
}

function FormHarness() {
  return (
    <>
      <button type="button">Behind before</button>
      <ModalDialog labelledBy="form-title" onClose={() => {}}>
        <h3 id="form-title">Form dialog</h3>
        <input aria-label="Name" />
        <fieldset>
          <legend>Visibility</legend>
          <label>
            <input type="radio" name="visibility" defaultChecked />
            Public
          </label>
          <label>
            <input type="radio" name="visibility" />
            Private
          </label>
        </fieldset>
        <button type="button" disabled>
          Save
        </button>
      </ModalDialog>
      <button type="button">Behind after</button>
    </>
  );
}

describe('ModalDialog', () => {
  test('moves focus into the dialog and returns it to the opener on close', () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);

    expect(screen.getByRole('dialog', { name: 'Harness dialog' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  test('closes on Escape from inside the dialog', () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));

    fireEvent.keyDown(screen.getByRole('button', { name: 'Cancel' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('closes on backdrop clicks but not on clicks inside the panel', () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));

    fireEvent.click(screen.getByText('Body text'));
    expect(onClose).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog.parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('keeps Tab and Shift+Tab inside the dialog, wrapping between its first and last controls', async () => {
    const user = userEvent.setup();
    render(<FormHarness />);
    const name = screen.getByRole('textbox', { name: 'Name' });
    const publicRadio = screen.getByRole('radio', { name: 'Public' });
    expect(name).toHaveFocus();

    await user.tab();
    expect(publicRadio).toHaveFocus();
    // The unchecked radio and the disabled button come later, but Tab can't reach them.
    await user.tab();
    expect(name).toHaveFocus();
    await user.tab({ shift: true });
    expect(publicRadio).toHaveFocus();
  });

  test('makes the page behind the dialog inert while it is open', () => {
    render(
      <>
        <Harness />
        <p inert>Already inert</p>
      </>,
    );
    const opener = screen.getByRole('button', { name: 'Open' });
    const alreadyInert = screen.getByText('Already inert');
    fireEvent.click(opener);

    expect(opener).toHaveAttribute('inert');
    expect(screen.getByRole('dialog').closest('[inert]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(opener).not.toHaveAttribute('inert');
    expect(alreadyInert).toHaveAttribute('inert');
  });

  test('closes on Escape after focus has dropped to the page body', () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    screen.getByRole('button', { name: 'Cancel' }).blur();
    expect(document.body).toHaveFocus();

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
