import { act, render } from '@testing-library/react';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router-dom';
import { useScrollToTopOnNavigate } from './useScrollToTopOnNavigate';

let navigate: NavigateFunction;

function Page(): null {
  navigate = useNavigate();
  useScrollToTopOnNavigate();
  return null;
}

function mount(entries: string[]): void {
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Page />
    </MemoryRouter>,
  );
}

describe('useScrollToTopOnNavigate', () => {
  const top = { top: 0, left: 0, behavior: 'instant' };
  let scrollTo: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  afterEach(() => {
    scrollTo.mockRestore();
  });

  test('scrolls to the top when a link or a redirect opens another page', async () => {
    mount(['/play/select']);
    expect(scrollTo).not.toHaveBeenCalled();
    await act(() => navigate('/play?pattern=e30%3D&mode=edit'));
    await act(() => navigate('/about', { replace: true }));
    expect(scrollTo.mock.calls).toStrictEqual([[top], [top]]);
  });

  test('leaves Back and Forward to the browser', async () => {
    mount(['/play/select', '/play']);
    await act(() => navigate(-1));
    await act(() => navigate(1));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  test('keeps the position when only the query string changes', async () => {
    mount(['/explore']);
    await act(() => navigate('/explore?view=table'));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
