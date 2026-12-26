import { act, render } from '@testing-library/react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n/config';
import { routeTitle, usePageTitle } from './usePageTitle';

function TitledRoute({ pathname }: { pathname: string }): null {
  const { t } = useTranslation();
  usePageTitle(routeTitle(pathname, t));
  return null;
}

describe('routeTitle', () => {
  test('names the page, then the app', () => {
    const t = i18n.getFixedT('en');
    expect(routeTitle('/', t)).toBe('Game of Life | Draw, change the rules and share');
    expect(routeTitle('/settings', t)).toBe('Settings | Game of Life');
    expect(routeTitle('/account/boards/', t)).toBe('My boards | Game of Life');
    expect(routeTitle('/no-such-page', t)).toBe('Page not found | Game of Life');
  });

  test('leaves Play to name its board', () => {
    expect(routeTitle('/play', i18n.getFixedT('en'))).toBeUndefined();
  });

  test('uses the language of the translation function', () => {
    expect(routeTitle('/profile', i18n.getFixedT('es'))).toBe('Perfil | Juego de la Vida');
  });
});

describe('usePageTitle', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  test('follows a language change', async () => {
    render(<TitledRoute pathname="/account" />);
    expect(document.title).toBe('Account | Game of Life');
    await act(() => i18n.changeLanguage('es'));
    expect(document.title).toBe('Cuenta | Juego de la Vida');
  });

  test('leaves the title alone while it is undefined', () => {
    document.title = 'Glider | Play | Game of Life';
    render(<TitledRoute pathname="/play" />);
    expect(document.title).toBe('Glider | Play | Game of Life');
  });
});
