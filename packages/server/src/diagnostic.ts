import type { IncomingMessage, ServerResponse } from 'node:http';
import { negotiateLanguage } from './language.js';

/** The diagnostic page's text in one language. */
interface DiagnosticText {
  /** The language's writing direction, for `<html dir>`. */
  dir: 'ltr' | 'rtl';
  /** Returns the page title for the app named in the BFF's settings. */
  title: (app: string) => string;
  /** The page heading. */
  heading: string;
  /** Returns the line that shows the signed-in app identity. */
  identity: (userId: string) => string;
  /** The line shown without an app session. */
  noSession: string;
  /** The sign-in button's label. */
  signIn: string;
  /** The sign-out button's label. */
  signOut: string;
  /** The label of the link to the protected session probe. */
  probe: string;
  /** The line that says what the diagnostic doesn't touch. */
  scope: string;
  /** The status shown after the identity provider ends the browser session. */
  loggedOut: string;
}

/** The diagnostic page's text in each language it's written in. English, the source, is first. */
const TEXT = {
  en: {
    dir: 'ltr',
    title: (app) => `Game of Life BFF ${app}`,
    heading: 'Game of Life identity diagnostic',
    identity: (userId) => `App identity: ${userId}`,
    noSession: 'No app session.',
    signIn: 'Sign in with Player Character',
    signOut: 'Sign out of this browser session',
    probe: 'Protected session probe',
    scope: 'No boards or browser storage are accessed by this diagnostic.',
    loggedOut: 'The identity provider ended this browser session. Other devices remain signed in.',
  },
  es: {
    dir: 'ltr',
    title: (app) => `BFF de Game of Life ${app}`,
    heading: 'Diagnóstico de identidad de Game of Life',
    identity: (userId) => `Identidad en la aplicación: ${userId}`,
    noSession: 'No hay sesión de la aplicación.',
    signIn: 'Iniciar sesión con Player Character',
    signOut: 'Cerrar la sesión de este navegador',
    probe: 'Prueba de sesión protegida',
    scope: 'Este diagnóstico no accede a tableros ni al almacenamiento del navegador.',
    loggedOut:
      'El proveedor de identidad cerró la sesión de este navegador. Otros dispositivos mantienen su sesión.',
  },
} satisfies Record<string, DiagnosticText>;

/** A language the diagnostic page is written in. */
export type DiagnosticLanguage = keyof typeof TEXT;

/** A status the diagnostic page can show above the session state. */
export type DiagnosticNote = 'loggedOut';

/** What the diagnostic page shows. */
export interface DiagnosticPage {
  /** The page's language. */
  language: DiagnosticLanguage;
  /** The app's name in the BFF's settings, shown in the title. */
  app: string;
  /** The signed-in app identity, or `undefined` without an app session. */
  userId?: string;
  /** The CSRF token that the sign-in or sign-out form posts. */
  csrf: string;
  /** The status to show, if any. */
  note?: DiagnosticNote;
}

/** Returns text with HTML special characters escaped as numeric character references. */
function escape(value: string): string {
  return value.replace(/[&<>"']/g, (character): string => `&#${character.charCodeAt(0)};`);
}

/**
 * Chooses the diagnostic page's language from a request's `Accept-Language` header.
 *
 * @param header - The `Accept-Language` header, if the request has one.
 * @returns The best match, or English when the header names no language the page is written in.
 */
export function diagnosticLanguage(header: string | undefined): DiagnosticLanguage {
  return negotiateLanguage(header, Object.keys(TEXT) as DiagnosticLanguage[]) ?? 'en';
}

/**
 * Returns the identity diagnostic page's HTML: the session state and a sign-in or sign-out form,
 * with `<html lang>` and `dir` set to the page's language.
 */
export function diagnosticPage({ language, app, userId, csrf, note }: DiagnosticPage): string {
  const text: DiagnosticText = TEXT[language];
  const status = note ? escape(text[note]) : '';
  const session = escape(userId === undefined ? text.noSession : text.identity(userId));
  const button = escape(userId === undefined ? text.signIn : text.signOut);
  return `<!doctype html><html lang="${language}" dir="${text.dir}"><meta name="viewport" content="width=device-width"><title>${escape(text.title(app))}</title><h1>${escape(text.heading)}</h1><p role="status">${status}</p><p>${session}</p><form method="post" action="/${userId === undefined ? 'login' : 'logout'}"><input type="hidden" name="csrf" value="${escape(csrf)}"><button>${button}</button></form><p><a href="/protected">${escape(text.probe)}</a></p><p>${escape(text.scope)}</p></html>`;
}

/**
 * Sends the identity diagnostic page in the language that the request's `Accept-Language`
 * prefers. The response says it varies by `Accept-Language`, and sends only the origin as the
 * referrer of its links and form.
 */
export function sendDiagnosticPage(
  request: IncomingMessage,
  response: ServerResponse,
  page: Omit<DiagnosticPage, 'language'>,
): void {
  response.setHeader('Referrer-Policy', 'strict-origin');
  response.setHeader('Vary', 'Accept-Language');
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(
    diagnosticPage({ ...page, language: diagnosticLanguage(request.headers['accept-language']) }),
  );
}
