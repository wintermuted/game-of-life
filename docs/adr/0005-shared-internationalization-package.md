# 0005: Shared internationalization package

- Status: Proposed
- Date: 2026-12-20
- Supersedes: None
- Superseded by: None

## Context

The app already used i18next with English and Spanish catalogs, but the setup
lived in `packages/app`. The Pixel Art Builder (`packages/pixel-art-app`) has no
translations, and the UI libraries format numbers and dates and join messages
on their own. The wintermuted
[internationalization standard](https://github.com/wintermuted/corpo/blob/main/i18n/STANDARD.md)
(plan in [wintermuted/corpo#266](https://github.com/wintermuted/corpo/issues/266))
asks every app to be ready to translate: typed keys, plural keys,
interpolation, `Intl` formatting, language detection from `?lng=`, a saved
choice and the browser, `<html lang>` and `dir` that follow the language, and
pseudo-locales for testing. Two apps need the same setup, and the libraries
need the same formatters. This repository is the reference app that other
wintermuted repositories copy, so the setup should be small and easy to read.

## Decision

We will add a `@game-of-life/i18n` package that owns the shared mechanics and
no catalogs:

- `setupI18n`, which starts i18next with the language detector in the
  standard's order (`querystring`, then `localStorage`, then `navigator`),
  `caches: []`, and a `languageChanged` listener that saves only a choice made
  after startup. A `?lng=` value is never saved.
- `syncDocumentLanguage`, which keeps `<html lang>` and `dir` in step with the
  language, using `i18n.dir()`.
- `createFormatters` and `useFormatters`, which format numbers, dates, relative
  times and lists with `Intl` and the active language.
- `translateOrDefault`, for labels looked up by a runtime id with their English
  text as the fallback.
- The corpo pseudo-locale generator (`pseudo-locale.ts`), copied unchanged.

Each app owns its catalogs, typed keys (`CustomTypeOptions`) and a small
`src/i18n/config.ts` that calls `setupI18n` with its resources. Spanish is typed
against the English catalog, so a missing key fails the type check. The UI
libraries import `useFormatters` and `useTranslation`; they depend on
`@game-of-life/i18n` and on `react-i18next` as a peer, and they must not import
an app's catalogs. The app catalogs stay in the apps because the libraries
render the apps' words.

The corpo `catalog-check.ts` and `pseudo-locale-page.ts` helpers live in
`tools/i18n/`, next to `tools/a11y/`, because they run in tests and Playwright
rather than in the browser bundle.

Pattern names, categories, tags and descriptions are content, not UI text.
Ruleset, rule and palette names and descriptions are UI text, translated by
their stable ids with the English text from the data as the fallback. See
[Internationalization](../internationalization.md#catalog-data-content-or-ui-text).

## Alternatives considered

- Keep the setup in each app: rejected because the two apps would copy the same
  detection, document and formatter code, and the standard asks for one small
  setup that other repositories copy.
- Put the setup in `@game-of-life/ui`: rejected because `ui` is free of
  translation initialization by design (see
  [architecture](../architecture.md#application-and-package-boundaries)), and
  `ui-grid` and `ui-patterns` need the formatters too.
- Translate pattern names and descriptions in the engine package: rejected
  because `core` has no i18n dependency, pattern names are link keys
  (`?catalog=`, fork parents) and storage keys, and the names are proper nouns
  from the Life Lexicon.

## Consequences

A new app copies `packages/i18n` and a short `config.ts`, and gets language
detection, document attributes, formatters and pseudo-locales. The libraries
have one more workspace dependency, and `app`, the libraries and the build
order now include `i18n`. Changing a plural key means renaming it in both
catalogs, which the catalog check and the type check enforce. Pattern names,
categories and tags stay in English in the Spanish UI until a decision to
translate content at the display edge is made.
