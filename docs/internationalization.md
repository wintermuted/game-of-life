# Internationalization

The app is ready to translate. English is the source language and Spanish is the
shipped translation. Adding a language means adding a catalog. This follows the
wintermuted
[internationalization standard](https://github.com/wintermuted/corpo/blob/main/i18n/STANDARD.md);
the decision for the shared package is
[ADR 0005](adr/0005-shared-internationalization-package.md).

## Where things live

| Location                                      | Contents                                                                                                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/i18n/src/`                          | `@game-of-life/i18n`: `setupI18n`, `syncDocumentLanguage`, `useFormatters`, `translateOrDefault`, `isolate` and the pseudo-locale generator. No catalogs.                                                    |
| `packages/<app>/src/i18n/config.ts`           | The app's resources and its one `setupI18n` call.                                                                                                                                                            |
| `packages/<app>/src/i18n/i18next.d.ts`        | Types keys through `CustomTypeOptions`, so a key missing from English is a type error.                                                                                                                       |
| `packages/<app>/src/i18n/locales/`            | `en.ts` is the source; `es.ts` is typed as `Translation<typeof en>`. Large sections live in sibling modules such as `enPlay.ts`.                                                                             |
| `packages/app/src/i18n/locales/uiControls.ts` | The `uiControls` namespace: strings the UI libraries render, supplied by the app.                                                                                                                            |
| `tools/i18n/`                                 | `catalog-check.ts` and `pseudo-locale-page.ts`, copied unchanged from wintermuted/corpo `i18n/tools/`. Its `package.json` marks the folder as ES modules, so the app's Playwright run can import the helper. |
| `.oxlintrc.i18n.json`                         | The `react/jsx-no-literals` and `wintermuted-i18n/active-locale` rules, copied unchanged from corpo and listed last in `.oxlintrc.json`'s `extends`.                                                         |
| `tools/i18n-plugin.mjs`                       | The oxlint plugin that defines `wintermuted-i18n/active-locale`, copied unchanged from corpo. `.oxlintrc.i18n.json` loads it through `jsPlugins`.                                                            |
| `.stylelintrc.i18n.json`                      | The Stylelint rules that flag physical CSS, copied unchanged from corpo. `.stylelintrc.json` extends it and skips build output.                                                                              |
| `packages/<app>/e2e/`                         | The Playwright pseudo-locale pass (`pseudo-locale.e2e.ts`) and its `playwright.config.ts` one level up.                                                                                                      |

Copy `packages/i18n/src/pseudo-locale.ts`, `packages/i18n/src/isolate.ts`,
`.oxlintrc.i18n.json`, `.stylelintrc.i18n.json`, `tools/i18n-plugin.mjs` and
`tools/i18n/*.ts` byte for byte. They are excluded from the formatter, and
changes belong in corpo. Copy `pseudo-locale.ts` and `pseudo-locale-page.ts`
together, because the page check reads the marks and formats the generator writes.

## Choosing the language

`setupI18n` picks the language in this order: `?lng=`, a saved choice, then the
browser. A `?lng=` value is never saved, so a shared link or a test visit does
not change the reader's choice. Only picking a language in the app saves it
(`localStorage` key `i18nextLng`); restoring a backup in Settings puts back the
choice the backup holds, or removes it if the backup has none. The detector's
`caches` option is empty, and the save listener is attached after startup.

`syncDocumentLanguage` keeps `<html lang>` and `dir` in step with the active
language using `i18n.dir()`, so a right-to-left language mirrors the page.

Each page's title comes from the catalogs too, so it follows a language change.
`routeTitle` in `packages/app/src/app/components/usePageTitle.ts` gives each
route its page heading then the app's name (`app.pageTitle`, such as
`Settings | Game of Life`), and Home (`/`) keeps `app.documentTitle`
(`Game of Life | Draw, change the rules and share`). A path with no page gets
`app.notFoundTitle`. Play names its board and mode (`app.playTitle` and
`app.editTitle`, such as `R-Pentomino | Play | Game of Life`). Add a new
page's route and heading key to `PAGE_HEADINGS` in that file, or the page gets
the not-found title. The static HTML holds `app.documentTitle` until the app
starts.

The static HTML is the app shell, `index.html`. Its `<html lang>` and `dir`,
title, meta and social-preview descriptions (`app.description`), site name
(`app.title`) and `<noscript>` text (`app.noscript`) are `%SHELL_…%`
placeholders. `localizedShell` in `src/i18n/shell.ts`, a Vite plugin, fills
them from the catalogs. The development server and the build's `index.html`
get English. The build also writes `index.<language>.html` for each language,
and the hosted server answers app routes with the one that best matches the
request's `Accept-Language`, or with `index.html` when none does. The plugin
copies the page before Vite resolves the URLs of files it bundles, so
`index.html` can link only files in `public/`, and the build fails otherwise.
`vite.config.mts` loads the plugin with Vite's `runnerImport`, because Node
can't import the TypeScript catalogs itself.

Cloudflare, GitHub Pages and `vite preview` can't choose a shell for each request, so the
English shell's first script moves to `index.<language>.html` when the language
the app will start in has one. It picks that language the way the app's
detector does: `?lng=`, then the saved choice, then the browser's languages, an
exact match before a language part. It moves with the route in the `?/route`
form that `404.html` uses, which the next script turns back into the route, so
the address bar keeps the route. It never moves from a language shell, or from
an address that already names one, so it can't loop. The build lists the
languages with a shell in `%SHELL_LANGUAGES%`. The development server lists
only English, so it never moves. The hosted server's Content-Security-Policy
blocks inline scripts, so there `Accept-Language` alone chooses.
`src/i18n/shellScript.spec.ts` and `e2e/language-shell.e2e.ts` test it.

The identity server's diagnostic page (`/diagnostic`) can't import the app's
catalogs, so `packages/server/src/diagnostic.ts` holds its English and Spanish
text. It picks the language from `Accept-Language` too, falls back to English,
and sets `lang` and `dir` to match. A new language needs its text there as well.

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
- Match a letter shortcut with `shortcutLetter(event)` from `@game-of-life/ui`,
  not `event.key`, and a `[` or `]` shortcut with `shortcutBracket(event)`. They
  keep the typed character where a layout types it, such as AZERTY's letters or
  German's AltGr brackets, and on layouts that type something else there, such as
  Russian or Greek, they use the key's position, so the key a US layout labels
  with the letter or bracket works.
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
- Write Spanish in sentence case. A label, heading, button or sentence
  capitalises only its first word, as in "Guardar como", not "Guardar Como".
  Names keep their capitals: people, products, the game's name (Juego de la
  Vida), rulesets, patterns, keys, and pages or buttons that a text refers to,
  as in "Abrir en Jugar". `catalogs.spec.ts` fails on any other capital, so add
  a new name to its `SPANISH_NAMES`.
- Do not add or rename keys in only one language. Renaming a key is a breaking
  change for translators and tests; add the new key and move callers.

## Formatting

Use `useFormatters()` from `@game-of-life/i18n` in components. It returns
`formatNumber`, `formatDate`, `formatRelativeTime` and `formatList`, built on
`Intl` with the active language. `formatNumber` writes negative zero as `0`,
where `Intl` writes `-0`. Do not call `toLocaleString()`,
`toLocaleDateString()` or `new Intl.*(undefined, …)`, and do not write `'en'` or
`'en-US'` as the locale; lint fails on all of these. Sorting that users see uses
`Intl.Collator` with the active language. Sorting that builds a URL parameter or
storage key stays locale-independent on purpose.

Development and test builds call `installPseudoFormats()` in
`packages/app/src/i18n/config.ts`, before anything formats a value. It makes the
pseudo-locales format dates and numbers like Swiss English with accented letters,
such as `20.12.2026`, `20 Ḓḗƈ 2026` and, in `en-XA`, `1’234.5`, and leaves every
other language as it is. `en-Arab` formats as Arabic with Latin digits does: it
groups digits with a narrow no-break space (`1 234.5`), puts left-to-right marks
around signs and `%`, starts a price with a right-to-left mark (U+200F), as
Arabic and Hebrew do, so a currency symbol stays at its end of the number, and
writes month names right to left. The app formats no prices yet. So `12/20/2026` or
`1,234.5` in `en-XA` or `en-Arab` was formatted for `en-US`, and the
pseudo-locale pass fails on it.

Text for logs, URLs and storage isn't UI text, so it uses locale-independent
formats such as `String(number)` and `toISOString()`.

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
- Centre an absolutely positioned box with `inset-inline: 0`, a width such as
  `fit-content`, and `margin-inline: auto`, as the selection banner and the
  minimap's up and down pan buttons do. It lands in the same place in both
  directions. If other rules move the box with `inset-inline-start`, as they move
  the shared tooltip, centre it with `inset-inline-start: 50%` and
  `translateX(calc(-50% * var(--inline-direction)))` instead.
- Things that follow the board's own axes stay physical. The board is not
  mirrored, so the minimap's left and right pan buttons keep their sides, each
  with a one-line Stylelint exception that says why.
- A popover that a script places by pixel position uses `getPopoverAnchor` from
  `@game-of-life/ui-controls`, which anchors it past the icon's inline-end edge.
  `.rules-popover-floating` shifts it back by its own width in right-to-left text.
- Isolate a value whose direction can differ from the text around it, such as a
  name, a code or a key name, so it keeps its order in right-to-left text. In
  markup, put it in `<bdi>`, with `translate="no"` for user data and codes, as the
  color leaderboard does with `#C084FC`; key names, which read left to right in
  every language, use `dir="ltr"`, as the shortcuts dialog's `<kbd>` does. In a
  string the browser draws as plain text, such as a CSS tooltip's
  `attr(data-tooltip)` or a native `title`, wrap the value with `isolate()` from
  `@game-of-life/i18n`, which adds U+2068 and U+2069. `packages/i18n/src/isolate.ts`
  is a copy of corpo's `isolate()`. An `aria-label` and a value
  formatted with `Intl` for the active locale need nothing. A value that moves
  with `?lng=en-Arab`, such as `C084FC#`, isn't isolated, and the pseudo-locale
  pass fails it.
- Components isolate the values they render. Don't isolate values with an i18next
  hook, as corpo's standard decided: a hook would put U+2068 and U+2069 into every
  English value, where they stay in accessible names and copied text, and it can't
  reach a value `<Trans>` renders as an element or a value shown outside a message.
- `@wintermuted/ui-react`'s `ColorPicker` gives each swatch its bare hex code as a
  native `title`, so the draw color picker's swatches showed `#f97316` as
  `f97316#` in `en-Arab`. `DrawColorPicker` wraps those titles with `isolate()`
  after each render, until the library isolates them itself.
- A name inside a message gets `<value>` tags in the catalog, as in
  `Forked from <value>{{name}}</value>`, and renders with `<Trans>` and
  `components={{ value: <bdi translate="no" /> }}`, as the Play page's about panel,
  fork badge and confirm and popularity dialogs, the Profile page's owner lines and
  the Account pages' board summaries and confirmations do. A toast or notice that
  holds a `Message` renders it with `MessageText` (`packages/app/src/i18n/`), which
  does the same; `messageText` returns plain text, for places that can't hold markup.
  A name on its own still needs a `<bdi>` inside its block: alone in a right-to-left
  heading or link, `#1 fan` draws as `fan #1`. Keep the block's own direction, so it
  stays aligned with the page, rather than giving it `dir="auto"`. Explore's cards,
  table, source badges and author headings, the about panel's list of forks and the
  stamp menu put names in `<bdi translate="no">` this way. The document title wraps the
  board name with `isolate()`, and so does Explore's author filter, because the
  shared filter takes its option labels as strings.
- Ruleset names and rule codes aren't user data. Ruleset names are catalog text,
  translated with the message around them, and rule codes such as `B3/S23` start
  with a Latin letter, so the ruleset badges, filters and Rules heading need no
  isolation.
- JSON is code, so it reads left to right in every language: Cell Data and the
  Settings page's storage preview put it in a `<pre dir="ltr">`. The storage
  preview shows exactly what is stored, so it isn't translated, and text saved
  while testing a pseudo-locale, such as an `en-Arab` board name, shows as saved.
  That is intended: the preview is for checking what's in storage.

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

## Pseudo-locales and checks

Development and test builds add two pseudo-locales generated from English:
`en-XA` (accented, about 40% longer, left to right) and `en-Arab` (each word
reversed between Arabic letter marks, right to left). Production builds drop them.
Open any page with `?lng=en-XA` or `?lng=en-Arab` to look for text that did not
come from a catalog, clipped text and layouts that do not mirror. Both mark each
interpolated value with invisible tag characters (U+E007B before it and U+E007D
after it), which tell the pass a value, such as a pattern name, from catalog text
without changing layout, and both have their own date and number formats (see
[Formatting](#formatting)). So `en-Arab` lays out a value as a real right-to-left
catalog would, and a value the app doesn't isolate moves, such as `#C084FC`
showing as `C084FC#` (see [Layout direction](#layout-direction)). `en-XA` puts
its filler after a space when a message ends in a value, even a tagged one such
as `Forked from <value>{{name}}</value>`, so the value stays a word of its own.

Checks that run in CI:

- **Catalog check.** `packages/app/src/i18n/catalogs.spec.ts` runs corpo's
  `checkCatalogs`: every language has English's keys, plural forms and
  interpolation variables, and every key the code uses exists. It cannot find
  keys built at runtime, such as ``t(`patterns.errors.${code}`)``, and it does not
  report unused keys. The same spec fails on a Spanish word that ends in `cion`,
  `sion` or `xion` without its accent, on a Spanish question that doesn't
  open with `¿`, and on a capital in Spanish text that neither starts a sentence
  nor belongs to a name.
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
- **Pseudo-locale pass.** `npx nx run @game-of-life/app:pseudo-locale` (or
  `npm run test:pseudo-locale`) builds the app in `e2e` mode, which keeps
  the pseudo-locales, and loads each page with `?lng=en-XA` and `?lng=en-Arab`
  through corpo's `expectPseudoLocalized`. It fails on visible text, titles and
  `aria-label`, `title`, `alt` and `placeholder` values that are still ASCII
  English, on numbers and dates formatted for `en-US`, such as `1,234` or
  `12/20/2026`, on a wrong `<html lang>` or `dir`, on sideways scrolling, and on a
  page that answers with an error status. It also fails a container that holds the
  main content when it scrolls sideways or cuts content off, and in `en-Arab` a value
  drawn in a different order from how it reads isolated, which corpo's
  `findReorderedValues` finds. It names the element, as in
  `title "#f97316" on button.wm-color-swatch moves "#f97316" to "f97316#"`. It logs
  for review, without failing, a strip such as a tab list that scrolls, a container
  that scrolls code or a table, and text cut short with an ellipsis. It skips a
  value that a message
  interpolates into an attribute or the title, such as the board title in My
  boards' `Open {{title}} in Play` labels, unless all of it is an `en-US` number
  or date. The suite loads Home again in the dark theme, since the footer's theme
  switch names the theme it turns on and reads "Light" only there. It loads
  Explore's cards and table 1280 and 360 px wide
  and fails when a ruleset badge's text runs past the edge of its card or column,
  which corpo's check can't see because the page doesn't scroll sideways. It also
  loads Play at 1280 × 800, 1024 × 700 and 320 × 740 in play and edit mode and
  fails when a tooltip of the board's toolbar or minimap leaves the board or wraps
  to more than two lines, or a minimap tooltip covers another of its buttons. Run
  `npx playwright install chromium` once first. The CI job is
  `pseudo-locales`, which runs in the same Playwright image as the accessibility
  job.
- **Spanish layout.** `packages/app/e2e/spanish-layout.e2e.ts` runs with the
  pseudo-locale pass. The pseudo-locales keep pattern and ruleset names in
  English, as content, while Spanish translates them, so it loads Play and
  Profile in Spanish at 1280, 360 and 320 px. It fails when a value in Play's
  pattern details is cut short, when a board name runs past its column in
  Profile's table, or when two of that table's headers read the same. It also
  checks that long one-word titles stay inside the column in English.
- **Right-to-left layout.** `packages/app/e2e/rtl-layout.e2e.ts` runs with the
  pseudo-locale pass. It loads Play at 1280 × 800 in English and `en-Arab` and
  fails when a count in the live cells leaderboard, the Cell Data section's Copy
  button or a toast's close button isn't at the inline end of its row, bar or
  toast, or the Copy button's border isn't on its inline-start side.
  `packages/app/src/index.css` mirrors these until a `@wintermuted/ui-theme`
  release includes wintermuted/wintermuted-ui#169. It also fails when the Cell
  Data JSON doesn't read left to right from the code block's left edge, or the
  code sample around it doesn't follow the page's direction.
- **Names in right-to-left text.** `packages/app/e2e/rtl-names.e2e.ts` runs with the
  pseudo-locale pass. The pass's order check sees only the names the routes show,
  which are plain words, so this suite gives people and boards names such as
  `#1 fan` and `5 MB!`, and fails when one draws out of order in `en-Arab`. The
  `e2e` build has hosted
  sign-in off, so `playwright.config.ts` also starts a development server with
  `VITE_LOCAL_IDENTITY=1`, and `e2e/signedIn.ts` answers its session and board
  requests in the browser. The checks of Play's account panel, My boards and the
  stars dialog run there.

The app's pages are listed in `packages/app/e2e/routes.mjs`, which the
accessibility check shares, so a new route is covered by both. The `routes.mjs` list covers every route reachable without signing in.
Its `STATES` list holds what people open on those pages after they load, such as
the Patterns tab, menus, dialogs and the toasts on Play and Explore. Both checks open each one on a
desktop and on a phone, so add a new menu, dialog or panel there too.

When the pass reports text, fix it in this order:

1. If it is interface text, move it into the catalogs.
2. If it is never translated, such as a code, a glyph, sample data or something a
   person typed, mark the element `translate="no"`. The check skips it.
3. If only part of a translated sentence in visible text is content, such as the
   pattern name in `Forked from {{name}}`, add it to the spec's `allow` list. The
   app's `e2e/catalogContent.ts` builds one from the pattern catalog. Every entry
   needs a comment that says why. A value interpolated into an attribute or the
   title doesn't need one.

If the pass reports a number or date formatted for `en-US`, format it with
`useFormatters()` and the active language instead of adding an `allow` entry.

If it reports a value as moved, isolate the value where it's rendered (see
[Layout direction](#layout-direction)) instead of adding an `allow` entry. If it
reports a container that scrolls sideways or cuts content off, make its content
fit: let text wrap and give the content no fixed width.

The pass allows these on purpose: pattern names, categories and tags (catalog
content, see above), the demo patterns and their demo authors, rule notation
such as `B3/S23` or the rules panel's `S0-1`, hex color codes, and keyboard key
names such as `Space` or `Shift+F10` in text that holds nothing else. Seeded
profile fields are marked `translate="no"` because they are stored sample data.

## Not covered yet

- Pattern names, categories, tags and descriptions are English in every language.
- Seeded sample profiles and boards (`creatorProfileMap`, `StoredProfileUser`,
  and `socialPatternCatalog.ts`) contain English display text.
- With JavaScript off, Cloudflare, GitHub Pages and `vite preview` serve the English
  `index.html`, so a reader without scripts, and a link preview, sees English
  there.
- Language names in the language selector are endonyms by design (`English`,
  `Español`) and are not translated. They are marked `translate="no"`.
- Real translations beyond Spanish, and review of the Spanish text by a native
  speaker. Strings translated by the agent are listed in each pull request.
