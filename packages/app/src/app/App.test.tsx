import { vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { ThemeProviderWrapper } from './ThemeContext';

// Mock canvas getContext to avoid JSDOM canvas errors
beforeAll(() => {
  Object.defineProperty(window, 'localStorage', {
    value: {
      getItem: vi.fn(() => 'light'),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    },
    writable: true,
  });
});

describe('App Dark Mode Toggle', () => {
  test('static account preview never requests an identity service', () => {
    const fetcher = vi.spyOn(globalThis, 'fetch');
    render(
      <MemoryRouter initialEntries={['/account']}>
        <ThemeProviderWrapper>
          <App />
        </ThemeProviderWrapper>
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('not this static preview');
    expect(screen.queryByRole('button', { name: 'Sign in with Player Character' })).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockRestore();
  });
  it('renders dark mode toggle button', () => {
    render(
      <MemoryRouter>
        <ThemeProviderWrapper>
          <App />
        </ThemeProviderWrapper>
      </MemoryRouter>,
    );
    const toggleButton = screen.getByTitle(/toggle dark mode/i);
    expect(toggleButton).toHaveAccessibleName('Dark');
  });

  it('toggles between light and dark mode when button is clicked', () => {
    render(
      <MemoryRouter>
        <ThemeProviderWrapper>
          <App />
        </ThemeProviderWrapper>
      </MemoryRouter>,
    );
    const toggleButton = screen.getByTitle(/toggle dark mode/i);

    // Initial state should show dark mode icon (Brightness4Icon) in light mode
    // After clicking, should show light mode icon (Brightness7Icon) in dark mode
    fireEvent.click(toggleButton);
    expect(window.localStorage.setItem).toHaveBeenCalledWith('themeMode', 'dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

    // Verify the button is still present after toggle
    expect(toggleButton).toBeInTheDocument();
  });

  it('renders navigation buttons', () => {
    render(
      <MemoryRouter>
        <ThemeProviderWrapper>
          <App />
        </ThemeProviderWrapper>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /game of life/i })).toHaveAttribute('href', '/');
    expect(screen.getByLabelText(/play/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/about/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/view source/i)).toBeInTheDocument();
  });

  it('links the English accessibility statement from the footer', () => {
    render(
      <MemoryRouter>
        <ThemeProviderWrapper>
          <App />
        </ThemeProviderWrapper>
      </MemoryRouter>,
    );

    const footer = screen.getByRole('navigation', { name: 'Global footer' });
    const link = within(footer).getByRole('link', { name: 'Accessibility' });
    expect(link).toHaveAttribute(
      'href',
      'https://github.com/wintermuted/game-of-life/blob/master/docs/accessibility.md',
    );
    expect(link).toHaveAttribute('hreflang', 'en');
  });

  it('lists shortcut keys left to right, as typed, in every language', () => {
    render(
      <MemoryRouter>
        <ThemeProviderWrapper>
          <App />
        </ThemeProviderWrapper>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    const keys = [...screen.getByRole('dialog').querySelectorAll('kbd')];
    expect(keys.length).toBeGreaterThan(0);
    expect(new Set(keys.map((key) => key.dir))).toStrictEqual(new Set(['ltr']));
  });

  test('shows a not-found view with a link home for a path with no page', () => {
    const warn = vi.spyOn(console, 'warn');
    render(
      <MemoryRouter initialEntries={['/no-such-page']}>
        <ThemeProviderWrapper>
          <App />
        </ThemeProviderWrapper>
      </MemoryRouter>,
    );

    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { level: 1 })).toHaveTextContent('Page not found');
    expect(within(main).getByRole('link', { name: 'Go to the home page' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('No routes matched'));
    warn.mockRestore();
  });
});
