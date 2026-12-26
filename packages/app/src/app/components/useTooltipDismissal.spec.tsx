import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  TOOLTIP_DISMISSED_ATTRIBUTE,
  TOOLTIP_HELD_ATTRIBUTE,
  useTooltipDismissal,
} from './useTooltipDismissal';

function Toolbar({
  onGrabPan,
  onElsewhere,
}: {
  onGrabPan?: () => void;
  onElsewhere?: () => void;
}): React.JSX.Element {
  useTooltipDismissal();
  return (
    <>
      <span className="control-tooltip-trigger" data-tooltip="Grab pan" data-testid="trigger">
        <button type="button" onClick={onGrabPan}>
          Grab pan
        </button>
      </span>
      <button type="button" onClick={onElsewhere}>
        Elsewhere
      </button>
    </>
  );
}

function focusGrabPanAndPress(key: string): void {
  const button = screen.getByRole('button', { name: 'Grab pan' });
  button.focus();
  fireEvent.keyDown(button, { key });
}

function Minimap(): React.JSX.Element {
  useTooltipDismissal();
  return (
    <>
      <div className="grid-overlay-minimap">
        <div data-testid="frame">
          {['Pan left', 'Pan down'].map((name) => (
            <span key={name} className="control-tooltip-trigger" data-tooltip={name}>
              <button type="button">{name}</button>
            </span>
          ))}
        </div>
      </div>
      <span className="control-tooltip-trigger" data-tooltip="Grab pan">
        <button type="button">Grab pan</button>
      </span>
    </>
  );
}

// Returns the tooltips useTooltipDismissal holds open.
function heldTooltips(): (string | null)[] {
  return [...document.querySelectorAll(`[${TOOLTIP_HELD_ATTRIBUTE}]`)].map((trigger) =>
    trigger.getAttribute('data-tooltip'),
  );
}

function hover(name: string, pointerType = 'mouse'): void {
  fireEvent.pointerOver(screen.getByRole('button', { name }), { pointerType });
}

// jsdom has no hit testing, so each test says what's under the pointer.
const elementFromPoint = vi.fn((): Element | null => null);

describe('useTooltipDismissal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    elementFromPoint.mockReset().mockReturnValue(null);
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: elementFromPoint,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'elementFromPoint');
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

  test('passes a press on a tooltip to the control it covers, not to its trigger', () => {
    const grabPan = vi.fn();
    const elsewhere = vi.fn();
    render(<Toolbar onGrabPan={grabPan} onElsewhere={elsewhere} />);
    const trigger = screen.getByTestId('trigger');
    const covered = screen.getByRole('button', { name: 'Elsewhere' });
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 32, 24));
    elementFromPoint.mockReturnValue(covered);

    fireEvent.pointerDown(trigger, { clientX: 60, clientY: 20 });
    fireEvent.pointerUp(covered, { clientX: 60, clientY: 20 });
    expect(elsewhere).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(trigger, { clientX: 60, clientY: 20 });
    fireEvent.pointerUp(document.body, { clientX: 200, clientY: 200 });
    fireEvent.pointerDown(trigger, { clientX: 60, clientY: 20, button: 2 });
    fireEvent.pointerUp(covered, { clientX: 60, clientY: 20, button: 2 });
    expect(elsewhere).toHaveBeenCalledTimes(1);
    expect(grabPan).not.toHaveBeenCalled();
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

  test('holds a minimap tooltip while the pointer crosses the minimap, until it reaches another trigger or leaves', () => {
    render(<Minimap />);
    hover('Pan down');
    fireEvent.pointerOver(screen.getByTestId('frame'), { pointerType: 'mouse' });
    expect(heldTooltips()).toStrictEqual(['Pan down']);

    hover('Pan left');
    expect(heldTooltips()).toStrictEqual(['Pan left']);
    hover('Grab pan');
    expect(heldTooltips()).toStrictEqual([]);

    hover('Pan left');
    fireEvent.pointerOver(document.body, { pointerType: 'mouse' });
    expect(heldTooltips()).toStrictEqual([]);

    hover('Pan left');
    fireEvent.pointerOut(screen.getByTestId('frame'), { relatedTarget: null });
    expect(heldTooltips()).toStrictEqual([]);

    hover('Pan down', 'touch');
    expect(heldTooltips()).toStrictEqual([]);
  });

  test('hides a held minimap tooltip on Escape and holds it again only once it shows afresh', () => {
    render(<Minimap />);
    hover('Pan down');
    fireEvent.pointerOver(screen.getByTestId('frame'), { pointerType: 'mouse' });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    const trigger = screen.getByRole('button', { name: 'Pan down' }).parentElement;
    expect(heldTooltips()).toStrictEqual([]);
    expect(trigger).toHaveAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);

    hover('Pan down');
    expect(heldTooltips()).toStrictEqual([]);
    fireEvent.pointerOut(screen.getByRole('button', { name: 'Pan down' }));
    act(() => vi.runAllTimers());
    hover('Pan down');
    expect(heldTooltips()).toStrictEqual(['Pan down']);
  });

  test('releases a held minimap tooltip when keyboard focus moves to another trigger', () => {
    render(<Minimap />);
    hover('Pan down');
    fireEvent.pointerOver(screen.getByTestId('frame'), { pointerType: 'mouse' });
    screen.getByRole('button', { name: 'Pan down' }).focus();
    expect(heldTooltips()).toStrictEqual(['Pan down']);

    screen.getByRole('button', { name: 'Pan left' }).focus();
    expect(heldTooltips()).toStrictEqual([]);

    hover('Pan down');
    fireEvent.pointerOver(screen.getByTestId('frame'), { pointerType: 'mouse' });
    screen.getByRole('button', { name: 'Grab pan' }).focus();
    expect(heldTooltips()).toStrictEqual([]);
  });
});
