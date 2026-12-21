import type { Translation } from './translation';

/** The English translations in the `uiControls` namespace. */
export const en = {
  invalidHex: 'Enter a six-digit hexadecimal color, such as #123456.',
};

/** The Spanish translations in the `uiControls` namespace. */
export const es: Translation<typeof en> = {
  invalidHex: 'Introduce un color hexadecimal de seis digitos, como #123456.',
};
