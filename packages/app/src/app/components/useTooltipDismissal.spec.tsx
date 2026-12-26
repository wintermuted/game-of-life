import { act, fireEvent, render, screen } from '@testing-library/react';
import { TOOLTIP_DISMISSED_ATTRIBUTE, useTooltipDismissal } from './useTooltipDismissal';

function Toolbar(): React.JSX.Element {
  useTooltipDismissal();
  return (
    <>
      <span className="control-tooltip-trigger" data-tooltip="Grab pan" data-testid="trigger">
        <button type="button">Grab pan</button>
      </span>
      <button type="button">Elsewhere</button>
    </>
  );
}

function focusGrabPanAndPress(key: string): void {
  const button = screen.getByRole('button', { name: 'Grab pan' });
  button.focus();
  fireEvent.keyDown(button, { key });
}

describe('useTooltipDismissal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('hides the focused trigger tooltip on Escape and leaves focus and the key press alone', () => {
    render(<Toolbar />);
    const seenByOthers = vi.fn((event: KeyboardEvent) => event.defaultPrevented);
    window.addEventListener('keydown', seenByOthers);
    focusGrabPanAndPress('Escape');
    window.removeEventListener('keydown', seenByOthers);

    expect(screen.getByTestId('trigger')).toHaveAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);
    expect(screen.getByRole('button', { name: 'Grab pan' })).toHaveFocus();
    expect(seenByOthers.mock.results).toStrictEqual([{ type: 'return', value: false }]);
  });

  test('ignores other keys', () => {
    render(<Toolbar />);
    focusGrabPanAndPress('Enter');
    expect(screen.getByTestId('trigger')).not.toHaveAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);
  });

  test('hides a tooltip that is pressed on, but not when its button is pressed', () => {
    render(<Toolbar />);
    const trigger = screen.getByTestId('trigger');
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 32, 24));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Grab pan' }), {
      clientX: 20,
      clientY: 20,
    });
    expect(trigger).not.toHaveAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);

    fireEvent.pointerDown(trigger, { clientX: 60, clientY: 20 });
    expect(trigger).toHaveAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);
  });

  test('keeps the tooltip hidden while the trigger still holds focus', () => {
    render(<Toolbar />);
    focusGrabPanAndPress('Escape');
    fireEvent.pointerOut(screen.getByTestId('trigger'));
    act(() => vi.runAllTimers());
    expect(screen.getByTestId('trigger')).toHaveAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);
  });

  test('lets the tooltip show again once focus leaves the trigger', () => {
    render(<Toolbar />);
    focusGrabPanAndPress('Escape');
    screen.getByRole('button', { name: 'Elsewhere' }).focus();
    act(() => vi.runAllTimers());
    expect(screen.getByTestId('trigger')).not.toHaveAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);
  });

  test('clears the dismissal when the app unmounts', () => {
    const { unmount } = render(<Toolbar />);
    focusGrabPanAndPress('Escape');
    const trigger = screen.getByTestId('trigger');
    unmount();
    expect(trigger).not.toHaveAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);
  });
});
