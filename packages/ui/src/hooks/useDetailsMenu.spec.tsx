import { fireEvent, render, screen } from '@testing-library/react';
import { useDetailsMenu } from './useDetailsMenu';

function Menu() {
  const outer = useDetailsMenu();
  const inner = useDetailsMenu();
  return (
    <>
      <details data-testid="outer" {...outer}>
        <summary>Stamps</summary>
        <input type="search" aria-label="Search stamps" />
        <details data-testid="inner" {...inner}>
          <summary>Filter</summary>
          <button type="button">Oscillators</button>
        </details>
        <button type="button">Glider</button>
      </details>
      <button type="button">Next control</button>
    </>
  );
}

function openMenu(testId: string): HTMLDetailsElement {
  const menu = screen.getByTestId(testId) as HTMLDetailsElement;
  menu.open = true;
  return menu;
}

describe('useDetailsMenu', () => {
  test('closes the menu when focus moves outside it, but not when it moves within it', () => {
    render(<Menu />);
    const menu = openMenu('outer');
    screen.getByRole('searchbox', { name: 'Search stamps' }).focus();

    const glider = screen.getByRole('button', { name: 'Glider' });
    glider.focus();
    expect(menu.open).toBe(true);

    fireEvent.focusOut(glider, { relatedTarget: null });
    expect(menu.open).toBe(true);

    screen.getByRole('button', { name: 'Next control' }).focus();
    expect(menu.open).toBe(false);
  });

  test('closes only the innermost menu on Escape and moves focus to its summary', () => {
    render(<Menu />);
    const outer = openMenu('outer');
    const inner = openMenu('inner');
    const oscillators = screen.getByRole('button', { name: 'Oscillators' });
    oscillators.focus();

    fireEvent.keyDown(oscillators, { key: 'Escape' });
    expect(inner.open).toBe(false);
    expect(outer.open).toBe(true);
    expect(screen.getByText('Filter')).toHaveFocus();

    fireEvent.keyDown(screen.getByText('Filter'), { key: 'Escape' });
    expect(outer.open).toBe(false);
    expect(screen.getByText('Stamps')).toHaveFocus();
  });

  test('closes the menu when a pointer is pressed outside it', () => {
    render(<Menu />);
    const menu = openMenu('outer');

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Glider' }));
    expect(menu.open).toBe(true);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Next control' }));
    expect(menu.open).toBe(false);
  });
});
