# Internationalization

The app is ready to translate. English is the source language and Spanish is the
shipped translation. Adding a language means adding a catalog. This follows the
wintermuted
[internationalization standard](https://github.com/wintermuted/corpo/blob/main/i18n/STANDARD.md);
the decision for the shared package is
[ADR 0005](adr/0005-shared-internationalization-package.md).

## Where things live

| Location                                      | Contents                                                                                                                                                                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/i18n/src/`                          | `@game-of-life/i18n`: `setupI18n`, `syncDocumentLanguage`, `syncDocumentTitle`, `useFormatters`, `translateOrDefault` and the pseudo-locale generator. No catalogs.                                            |
| `packages/<app>/src/i18n/config.ts`           | The app's resources and its one `setupI18n` call.                                                                                                                                                              |
| `packages/<app>/src/i18n/i18next.d.ts`        | Types keys through `CustomTypeOptions`, so a key missing from English is a type error.                                                                                                                         |
| `packages/<app>/src/i18n/locales/`            | `en.ts` is the source; `es.ts` is typed as `Translation<typeof en>`. Large sections live in sibling modules such as `enPlay.ts`.                                                                               |
| `packages/app/src/i18n/locales/uiControls.ts` | The `uiControls` namespace: strings the UI libraries render, supplied by the app.                                                                                                                              |
| `tools/i18n/`                                 | `catalog-check.ts` and `pseudo-locale-page.ts`, copied unchanged from wintermuted/corpo `i18n/tools/`. Its `package.json` marks the folder as ES modules, so both apps' Playwright runs can import the helper. |
| `.oxlintrc.i18n.json`                         | The `react/jsx-no-literals` and `wintermuted-i18n/active-locale` rules, copied unchanged from corpo and listed last in `.oxlintrc.json`'s `extends`.                                                           |
| `tools/i18n-plugin.mjs`                       | The oxlint plugin that defines `wintermuted-i18n/active-locale`, copied unchanged from corpo. `.oxlintrc.i18n.json` loads it through `jsPlugins`.                                                              |
| `.stylelintrc.i18n.json`                      | The Stylelint rules that flag physical CSS, copied unchanged from corpo. `.stylelintrc.json` extends it and skips build output.                                                                                |
| `packages/<app>/e2e/`                         | The Playwright pseudo-locale pass (`pseudo-locale.e2e.ts`) and its `playwright.config.ts` one level up.                                                                                                        |

Copy `packages/i18n/src/pseudo-locale.ts`, `.oxlintrc.i18n.json`,
`.stylelintrc.i18n.json`, `tools/i18n-plugin.mjs` and `tools/i18n/*.ts` byte for
byte. They are excluded from the formatter, and changes belong in corpo.

## Choosing the language

`setupI18n` picks the language in this order: `?lng=`, a saved choice, then the
browser. A `?lng=` value is never saved, so a shared link or a test visit does
not change the reader's choice. Only picking a language in the app saves it
(`localStorage` key `i18nextLng`). The detector's `caches` option is empty, and
the save listener is attached after startup.

`syncDocumentLanguage` keeps `<html lang>` and `dir` in step with the active
language using `i18n.dir()`, so a right-to-left language mirrors the page.
`syncDocumentTitle(i18n, key)` does the same for `document.title`, because the
static HTML can hold only one language. The app's key is `app.documentTitle`
(`Game of Life | Draw, change the rules and share`).

## Writing messages

- Use typed keys: `t('explore.title')`. A key that is not in `en.ts` fails the
  type check.
- Use interpolation, never concatenation: `t('profile.storageModeLine', { label, mode })`.
  `context` is reserved by i18next, so use another name such as `place`.
- Use plural keys with `count`: `resultsCount_one` and `resultsCount_other` in
  English. Every other language needs the forms `Intl.PluralRules` lists for it.
  Spanish also needs `_many`, which covers counts such as one million
  (`{{count, number}} de patrones`).
- Put keyboard key names in `…Hotkey` keys. The pseudo-locale generator leaves
  them as typed.
- Glyphs and syntax, such as `ⓘ` or JSON brackets, belong in named constants, not
  JSX literals.
- Labels looked up by a runtime id, such as palettes and rules, use
  `translateOrDefault(t, 'palettes.ocean.name', fallback)`, which falls back to
  the English text that ships with the data.
- The engine throws errors with codes, not UI text. `CoordinateParseError` has a
  `code` that `CustomPatternInput` maps to `patterns.errors.<code>`; its English
  `message` is for logs and tests.
- Keep notices, toasts and status lines that stay on screen as a `Message` from
  `src/i18n/message.ts`, a catalog key and values, and translate it with
  `messageText(t, message)` when it renders. Storing translated text would leave
  it in the old language after a language switch. A value can be a nested message
  or a `{ labelKey, fallback }` data label, which is translated with
  `translateOrDefault`.
- Do not add or rename keys in only one language. Renaming a key is a breaking
  change for translators and tests; add the new key and move callers.

## Formatting

Use `useFormatters()` from `@game-of-life/i18n` in components. It returns
`formatNumber`, `formatDate`, `formatRelativeTime` and `formatList`, built on
`Intl` with the active language. Do not call `toLocaleString()`,
`toLocaleDateString()` or `new Intl.*(undefined, …)`, and do not write `'en'` or
`'en-US'` as the locale; lint fails on all of these. Sorting that users see uses
`Intl.Collator` with the active language. Sorting that builds a URL parameter or
storage key stays locale-independent on purpose.

Text for logs, URLs, storage and the canvas server isn't UI text, so it uses
locale-independent formats such as `String(number)` and `toISOString()`. The Pixel
Art Builder's English error messages write numbers this way, such as
`4194304 pixels`, while the editor shows them formatted for the reader.

Tests run in English by default, so existing English assertions still hold.

## Layout direction

A right-to-left language mirrors the page, so write CSS with logical properties.
Open a page with `?lng=en-Arab` to check the result.

- Use `margin-inline-*`, `padding-inline-*`, `border-inline-*`, `inset-inline-*`,
  `text-align: start` or `end`, and the `border-start-start-radius` family. Do not
  use `left`, `right` or their `margin-`, `padding-` and `border-` forms, or `left`
  and `right` as values, such as `text-align: right`; Stylelint fails on them.
  Block-axis properties (`top`, `margin-top`, `width`) stay as they are.
- `--inline-direction` is `1` left to right and `-1` right to left (defined at the
  top of `App.css`). Use it where no logical property exists:
  `translateX(calc(-4px * var(--inline-direction)))` for a slide, and
  `rotate(calc(-90deg * var(--inline-direction)))` for a disclosure chevron.
- Centre an absolutely positioned box with `inset-inline: 0`, `width: fit-content`
  and `margin-inline: auto`, as the selection banner and the minimap's up and down
  pan buttons do. It lands in the same place in both directions. If other rules
  move the box with `inset-inline-start`, as they move the shared tooltip, centre
  it with `inset-inline-start: 50%` and
  `translateX(calc(-50% * var(--inline-direction)))` instead.
- Things that follow the board's own axes stay physical. The board is not
  mirrored, so the minimap's left and right pan buttons keep their sides, each
  with a one-line Stylelint exception that says why.
- A popover that a script places by pixel position uses `getPopoverAnchor` from
  `@game-of-life/ui-controls`, which anchors it past the icon's inline-end edge.
  `.rules-popover-floating` shifts it back by its own width in right-to-left text.
- Icons that show direction or order, such as undo, redo and moving a frame
  earlier or later, carry the `mirror-in-rtl` class in the Pixel Art Builder and
  flip under `dir="rtl"`. Media icons such as play and next generation keep their
  orientation, as is usual for transport controls.

## Catalog data: content or UI text

`packages/core/src/data/` holds the pattern catalog, rulesets and rules.

| Data                                       | Decision | Why                                                                                                                                        |
| ------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Pattern names                              | Content  | They are Life Lexicon proper names and link keys (`?catalog=`, fork parents, saved names). Translating them would break links and storage. |
| Pattern categories and tags                | Content  | They are filter identifiers in URLs and storage, and people add their own tags.                                                            |
| Pattern descriptions and reference URLs    | Content  | The engine has no i18n dependency, and there are only two descriptions.                                                                    |
| Ruleset names, rule names and descriptions | UI text  | They label controls. They are translated by stable id in `locales/enData.ts` and `esData.ts` with the data's English text as the fallback. |
| Palette names and descriptions             | UI text  | They label controls and are translated the same way.                                                                                       |

Content shows as stored in every language. Translating categories or tags at the
display edge is possible later, because the identifiers are stable.

## Pixel Art Builder

The Pixel Art Builder (`packages/pixel-art-app`) has its own catalogs in
`src/i18n/locales/` and uses the same `setupI18n`, with a language picker in the
editor and credits headers. The catalogs are split by area (`enSheet`,
`enErrors`, `enMessages`) and typed against English like the app's.

- Errors the reader sees are thrown as `PixelArtError(key, values)`. The UI
  translates them with `errorText(t, cause)`; the English `message` comes from
  the `enErrors` catalog, so the domain code, the canvas server and the tests keep
  English text and do not need i18next.
- Notices, errors and status lines that stay on screen are kept as a `Message`
  from `src/i18n/message.ts` and translated with `messageText(t, message)` when
  they render, so they follow a language switch. A `PixelArtError` behind an error
  stays data too: `causeMessage(cause)` and `failureMessage(result)` turn it into a
  nested message, and the canvas server's draft warning reaches the notice as an
  `{ error }` message. Text with no catalog entry, such as an error from outside
  the editor, is a `{ text }` message shown as it is.
- Artwork names, sample spritesheet names and credits, and the names people give
  frames and artwork are content, like pattern names. They are wrapped in
  `translate="no"` where they appear.
- The file-format validator reports each problem as a key and values, such as
  `docUnknownField` with `{ field }`, in a `PixelDocumentError`. `errorText`
  lists the translated problems, and its English `message` keeps them for logs
  and agents.
- Canvas server errors carry the same `key`, `values` and `problems` beside their
  `code`. The canvas maps them to the catalog and shows
  `canvasError` with the code (or `canvasStatus`) for errors it doesn't know, so
  server English never reaches the panel.
- `ThemeSelect` in `@wintermuted/ui-react` has fixed English labels, so the builder
  uses a small local `ThemeSelect` with translated options.

## Pseudo-locales and checks

Development and test builds add two pseudo-locales generated from English:
`en-XA` (accented, about 40% longer, left to right) and `en-Arab` (reversed text,
right to left). Production builds drop them. Open any page with `?lng=en-XA` or
`?lng=en-Arab` to look for text that did not come from a catalog, clipped text
and layouts that do not mirror.

Checks that run in CI:

- **Catalog check.** `packages/app/src/i18n/catalogs.spec.ts` and
  `packages/pixel-art-app/src/i18n/catalogs.spec.ts` run corpo's
  `checkCatalogs`: every language has English's keys, plural forms and
  interpolation variables, and every key the code uses exists. It cannot find
  keys built at runtime, such as ``t(`patterns.errors.${code}`)``, and it does not
  report unused keys.
- **Lint.** `.oxlintrc.i18n.json` turns on two rules that fail each browser
  package's `lint` target, which the CI `build` job runs. `react/jsx-no-literals`
  flags text in JSX that is not in a catalog, and string values of user-facing
  attributes such as `aria-label`, `title` and `placeholder`.
  `wintermuted-i18n/active-locale`, from `tools/i18n-plugin.mjs`, flags
  `toLocaleString()`, `toLocaleDateString()` and `toLocaleTimeString()` with no
  locale, `Intl` formatters such as `Intl.NumberFormat` with no locale, and `en` or
  `en-US` written as the locale. It can't see a locale held in a variable, and
  `packages/server` has no lint target, so the server isn't checked. Tests,
  stories and files under `e2e/`, `tests/` and `__tests__/` are exempt from both
  rules. Do not turn either rule off. If text can't be translated yet, add the
  narrowest exception with a reason and a link to an issue labeled `i18n`.
- **Stylelint.** `.stylelintrc.json` extends corpo's `.stylelintrc.i18n.json`, and
  `npm run lint:css` checks every stylesheet with it. The CI `tooling` job runs it
  on every pull request. It fails on CSS that doesn't mirror: `left`, `right` and
  the left and right forms of `margin`, `padding`, `scroll-margin`,
  `scroll-padding` and `border`; `left` and `right` as values of properties such as
  `text-align`, `float` and `background-position`; and four-value shorthands and
  `border-radius` values whose left and right sides differ. It can't see styles in
  a `style` prop or set from script. An exception is a
  `/* stylelint-disable-next-line <rule> -- <reason> */` comment on the line
  before, with a link to an `i18n` issue unless the layout mustn't mirror, as with
  the minimap's left and right pan buttons.
- **Pseudo-locale pass.** `npx nx run @game-of-life/app:pseudo-locale` and
  `npx nx run @game-of-life/pixel-art-app:pseudo-locale` (or
  `npm run test:pseudo-locale` for both) build the app in `e2e` mode, which keeps
  the pseudo-locales, and load each page with `?lng=en-XA` and `?lng=en-Arab`
  through corpo's `expectPseudoLocalized`. It fails on visible text, titles and
  `aria-label`, `title`, `alt` and `placeholder` values that are still ASCII
  English, on a wrong `<html lang>` or `dir`, and on sideways scrolling. Run
  `npx playwright install chromium` once first. The CI job is `pseudo-locales`,
  which runs in the same Playwright image as the accessibility job.

The app's pages are listed in `packages/app/e2e/routes.mjs`, which the
accessibility check shares, so a new route is covered by both. The Pixel Art
Builder's views and dialogs are in its own spec, because they are reached by
clicking. The `routes.mjs` list covers every route reachable without signing in.

When the pass reports text, fix it in this order:

1. If it is interface text, move it into the catalogs.
2. If it is never translated, such as a code, a glyph, sample data or something a
   person typed, mark the element `translate="no"`. The check skips it.
3. If only part of a translated sentence is content, such as an artwork name in
   `Open example {{name}}`, add it to the spec's `allow` list. The app's
   `e2e/catalogContent.ts` builds one from the pattern catalog; the Pixel Art
   Builder's spec matches the value of `{{name}}` in the message. Every entry
   needs a comment that says why.

The pass allows these on purpose: pattern names, categories and tags (catalog
content, see above), the demo patterns and their demo authors, rule notation
such as `B3/S23`, hex color codes, and keyboard key names. Pseudo-locales have no
date or number data, so `Intl` output stays English there. Seeded profile fields
are marked `translate="no"` because they are stored sample data.

## Not covered yet

- Pattern names, categories, tags and descriptions are English in every language.
- Seeded sample profiles and boards (`creatorProfileMap`, `StoredProfileUser`,
  and `socialPatternCatalog.ts`) contain English display text.
- The hosted server's diagnostic page (`packages/server/src/server.ts`) is
  English only and sets `lang="en"`.
- The static HTML in `index.html` (the `<noscript>` text and the meta
  description) is English only. The page title is translated by script.
- Language names in the language selector are endonyms by design (`English`,
  `Español`) and are not translated. They are marked `translate="no"`.
- `@wintermuted/ui-react` has fixed English text in the `Dialog` close button
  label and in `ThemeSelect`. The Pixel Art Builder works around `ThemeSelect`
  locally. The dialog label needs the `closeLabel` prop from
  [wintermuted/wintermuted-ui#169](https://github.com/wintermuted/wintermuted-ui/pull/169),
  tracked in [wintermuted/wintermuted-ui#166](https://github.com/wintermuted/wintermuted-ui/issues/166).
  Until it ships, the Pixel Art Builder pass allows `Close` and `Close dialog` on its
  two dialog views, with that link in the spec.
- Pixel Art Builder file-format validation messages and canvas-server messages are
  English only.
- Real translations beyond Spanish, and review of the Spanish text by a native
  speaker. Strings translated by the agent are listed in each pull request.
