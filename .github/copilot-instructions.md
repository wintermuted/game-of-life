# Conway's Game of Life

TypeScript Nx monorepo (npm workspaces) for a Vite/React 19 Game of Life app, its
component libraries, and an optional hosted identity server.
Read [Architecture](../docs/architecture.md) and [Development](../docs/development.md)
before structural or tooling changes; do not restate them here.

## Package boundaries

Source lives in `packages/*/src`; there is no top-level `src/`.

- `core`: pure engine, rules, patterns, and engine types; no UI frameworks.
- `util`: core-only helpers (grid encoding, URL state, coordinates, speed); no React.
- `api`: browser-storage services and record types; depends on util/core.
- `ui`: primitives, palettes, controlled theme context; no engine or feature imports.
- `ui-grid -> ui/core/util`, `ui-patterns -> ui/core`, `ui-controls -> ui-patterns/ui/core`.
- `app`: startup, routes/pages, translations, persistence, and orchestration.

Import through each package's public entry point (`@game-of-life/<name>`), never a
UI umbrella or deep path. Libraries must not import app; UI packages must not import
API. App owns preference persistence and translation initialization.

## Conventions

- Prefer pure functions; never mutate inputs (grids, rules, records).
- Use explicit return types, interfaces for object shapes, and no `any` outside tests.
- Keep authored source and test files at 500 total lines or fewer (Oxlint
  `max-lines`); split by responsibility. Never add exemptions or suppressions.
- Generic components come from `@wintermuted/ui-react`, styled by the app's single
  `@wintermuted/ui-theme/index.css` import. Prefer theme classes over custom CSS and
  ask before adding a variation the theme lacks. Keep domain defaults, translations,
  persistence, routing, and timing in local adapters.
- Keep reusable components in their owning `packages/ui*/src/components/`, and
  app-specific pages in `packages/app/src/app/components/`.

<!-- Begin ADR instruction snippet -->

## Architecture Decision Records

This repository records significant architecture decisions as ADRs in `docs/adr/`, following the [wintermuted ADR standard](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md).

- Before making an architectural change, read `docs/adr/README.md` and the relevant ADRs. Follow decisions with status `Accepted`. If a change would contradict an accepted ADR, say so and propose a superseding ADR instead of silently diverging.
- Propose a new ADR, in the same pull request as the change, when the change:
  - introduces a new runtime, infrastructure or hosting choice;
  - changes the data ownership or persistence model;
  - changes authentication, authorization or trust boundaries;
  - changes package or module boundaries;
  - adopts or removes a significant dependency or framework;
  - is otherwise expensive to reverse.
- Routine refactors, bug fixes, dependency version bumps and per-feature plans do not need an ADR.
- To write an ADR, copy `docs/adr/template.md` if this repository has one, otherwise the [corpo ADR template](https://github.com/wintermuted/corpo/blob/main/adr/template.md), to `docs/adr/NNNN-kebab-case-title.md` using the next unused four-digit number, and add it to the index in `docs/adr/README.md`. Set `Status: Proposed` unless the repository owner has already made the decision, in which case use `Accepted`. Proposed ADRs are not in force.
- Use the four statuses only (`Proposed`, `Accepted`, `Superseded`, `Deprecated`); put extra detail such as partial implementation in an optional `Status note:` bullet. `Status note` and repository-specific metadata bullets may be updated on accepted ADRs without changing `Date`.
- Link to ADR files or headings, not line anchors such as `#L13`.
- Do not rewrite accepted ADRs. To change direction, add a new ADR that supersedes the old one, and update the old ADR's `Status`, `Date` and `Superseded by` metadata and the index.
- Exception: when conforming existing ADRs to the standard during adoption, you may change their location, file name, title format, metadata and section order, but never the decision text, and keep their original `Date`. See [Conforming existing ADRs](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md#conforming-existing-adrs).

<!-- End ADR instruction snippet -->

<!-- Begin JSDoc instruction snippet -->

## Doc comments

This repository documents its TypeScript code with JSDoc comments, following the [wintermuted JSDoc standard](https://github.com/wintermuted/corpo/blob/main/jsdoc/STANDARD.md). When you add or change TypeScript code, write or update the doc comments for the declarations you add or change, in the same change.

- Document every module-level function, class, interface, type alias and enum, exported or not; every exported constant; and every non-private member of those classes, interfaces and object types. Functions include arrow functions assigned to constants.
- Comments are not required for tests, stories, config files, `.d.ts` files, generated code, private class members, nested functions, inline callbacks and inline object types. JavaScript files are out of scope.
- Use `/** */` comments with no `{type}` annotations. TypeScript already has the types.
- Start with a one-sentence summary that ends with a period. Use a verb phrase for functions, methods, hooks and components ("Returns ...", "Creates ...", "Shows ..."), and a noun phrase for classes, types, constants and properties ("The ..."). Start booleans with "Whether" and callbacks with "Called when". Don't start with the name, "This function" or "Helper".
- Say what the declaration is for and what the signature doesn't show: units, valid ranges, special values such as `undefined`, side effects and errors. Don't repeat the name or the type, describe the implementation, or mention tickets or history. When the summary says everything, stop there.
- Tags, in this order:
  - `@param name - Description.` when a parameter has something its name and type don't show. If you write one, write one for every parameter, in order. Don't write one for a destructured parameter.
  - `@returns Description.` when the summary doesn't say what is returned or misses cases. Never for `void` or React components.
  - ``@throws `ErrorClass` if condition.`` for each error the function throws itself.
  - `@default value` only on a React component prop whose default the repository's documentation tooling reads, in addition to "Defaults to ..." in the description.
  - `@example` only when the way to call it isn't obvious.
  - `@deprecated Use {@link Replacement} instead.` on anything callers should stop using.
  - Don't use `@type`, `@typedef`, `@property`, `@template` or other tags that repeat what TypeScript knows. Write defaults as "Defaults to ..." in the description.
- Overloads: comment each overload signature, not the implementation.
- React: comment the component with what the user sees or can do, and document every prop on its props type. Don't write `@param props` or `@returns` on a component.
- Existing comments: keep accurate ones, fix wrong or out-of-date ones, and remove `{type}` annotations.
- When the task is to add doc comments to existing code, change comments only: no code changes, renames or formatting changes. Mention any bugs you find in the pull request description instead of fixing them.
- Check the files you changed with `npx oxlint -c .oxlintrc.jsdoc.json -A all <path>`, or `npx eslint -c eslint.jsdoc.config.js <path>` in repositories that lint with ESLint, and add any missing comments it reports.

<!-- End JSDoc instruction snippet -->

<!-- Begin accessibility instruction snippet -->

## Accessibility

This repo follows the wintermuted accessibility standard: WCAG 2.2 Level AA, described in `accessibility/STANDARD.md` in wintermuted/corpo.

- Keep the shared accessibility lint config (`.oxlintrc.a11y.json`, or `eslint.a11y.config.js` in ESLint repos) identical to the corpo copy. Put repo-specific component mappings and rule options in this repo's own lint config.
- Don't turn off a jsx-a11y rule, a Storybook a11y test or an axe rule to make CI pass. Fix the barrier, or scope the exclusion as narrowly as possible with a reason and a link to an issue labeled `a11y`.
- Give every new page a Playwright axe check. Where this repo has Storybook, give every new component a story so the a11y addon tests it.
- Passing the automated checks doesn't prove a page is accessible. Before a public release, still check keyboard-only use, a screen reader, 200% zoom and 320px reflow, reduced motion, and contrast in every theme.
- Keep the accessibility statement, `docs/accessibility.md`, current: update it in the pull request that changes what the checks cover, fixes a known limitation or records a manual check, and list each open barrier issue, an `a11y` issue that describes something that doesn't work for someone, under Known limitations. Other `a11y` issues, such as badge, statement or check-coverage Tasks, don't go there. Don't call this app "WCAG compliant" or "conformant", and don't add a conformance claim or the W3C conformance logo, unless the owner asks and the standard's rule for conformance claims is met.

<!-- End accessibility instruction snippet -->

<!-- Begin internationalization instruction snippet -->

## Internationalization

This repo follows the wintermuted internationalization standard, described in `i18n/STANDARD.md` in wintermuted/corpo. Its Adoption notes list problems other repos ran into, each with its fix. The app is ready to translate: English is the source locale, and every language is a catalog.

- Put all user-facing text in the i18next catalog and render it with `t()` or `<Trans>`. That includes text in JSX, the `alt`, `aria-*`, `label`, `placeholder` and `title` attributes, the page title, toasts and error messages. Use interpolation (`"Signed in as {{name}}"`), never concatenation, and plural keys (`_one`, `_other`) with `count`.
- Add every new key to the English catalog. Give every other language the same keys and the plural forms `Intl.PluralRules` lists for it.
- Format dates, times, numbers, currency, units, lists and relative times with `Intl` and the active locale. Never call `toLocale*String()` without a locale or hard-code `en-US`, and label a place's time with its time zone. The pseudo-locales show `20.12.2026`, and `en-XA` shows `1’234.5`, so `12/20/2026` or `1,234.5` there means the active locale wasn't used. Use locale-independent formats, such as `toISOString()`, for CSV, URLs, APIs and logs.
- Use CSS logical properties (`margin-inline-start`, `inset-inline-end`) instead of `left` and `right`, and mirror icons that point in a direction with a `[dir="rtl"]` selector, not `:dir()`, which CSS minifiers can rewrite so it misses `en-Arab`. Don't give text containers fixed widths.
- Isolate an interpolated value whose direction can differ from the message's, such as a name, a code like `#C084FC`, a file name or a number with a unit: put it in `<bdi>`, with `translate="no"` for user data, or wrap it with `isolate()`, which puts it between U+2068 and U+2069, in a plain string such as a native `title`. Don't isolate values with an i18next hook. A value that moves with `?lng=en-Arab`, such as `C084FC#`, isn't isolated, and the pseudo-locale page check fails it.
- APIs return error codes, and the UI turns each one into a message.
- Keep the copied files unchanged: `.oxlintrc.i18n.json` (or `eslint.i18n.config.js`), `tools/i18n-plugin.mjs`, `.stylelintrc.i18n.json`, `pseudo-locale.ts`, `catalog-check.ts` and `pseudo-locale-page.ts`. Don't turn off a lint or Stylelint rule, skip a pseudo-locale page check, or add text to the helper's `allow` list to make CI pass. Fix the code, or add the narrowest exception, with a reason and a link to an issue labeled `i18n`. Mark text that's never translated, such as a product name or user input, with `translate="no"`.
- Detect the language from `?lng=`, then the reader's saved pick, then the browser's language. Save a language only from the app's language picker; keep the detector's `caches: []`. Keep `<html lang>` and `dir` in step with the language the app shows.
- Give every new page a Playwright check in both pseudo-locales, `en-XA` and `en-Arab`. Look at new UI with `?lng=en-XA` and `?lng=en-Arab` for clipped text and layouts that don't mirror. Make sure each checked route reaches the real page, not an error page or a fallback: give the test server what the page needs, and wait in `ready` for something only that page shows.
- For a name or other user data inside an accessible label, use visually hidden `<Trans>` text with the name in a `translate="no"` span. Where the label has to be an attribute, such as `alt` or `title`, interpolate the name with `t()`, which the page check skips. Don't add the name to `allow`.

<!-- End internationalization instruction snippet -->

In this repository the shared i18next setup is `@game-of-life/i18n` (`packages/i18n`), and each app has its own catalogs in `src/i18n/locales`. The copied files are `.oxlintrc.i18n.json`, `.stylelintrc.i18n.json`, `tools/i18n-plugin.mjs`, `packages/i18n/src/pseudo-locale.ts`, `packages/i18n/src/isolate.ts` and `tools/i18n/`. Lint's `wintermuted-i18n/active-locale` rule fails on dates and numbers formatted without the active locale, and `npm run lint:css` runs Stylelint, which fails on physical CSS such as `margin-left`. New app routes go in `packages/app/e2e/routes.mjs`. [docs/internationalization.md](../docs/internationalization.md) has the rest, including the content-or-UI-text decision for the pattern catalog.

<!-- Begin search instruction snippet -->

## Search engines

This repo's site follows the wintermuted search standard, described in `search/STANDARD.md` in wintermuted/corpo.

- When you add, rename or remove a page, decide whether search engines may index it. Landing, feature and help pages and the accessibility statement are indexable. Views of a person's own data, share links that carry state, the not-found view and Storybook aren't.
- Give every indexable page, in the HTML the server sends, its own title (15–60 characters) and description (70–160), a `rel=canonical` equal to its sitemap URL, Open Graph and X card tags with an absolute 1200×630 image and alt text, and `<html lang>`. Don't leave any of these to a script.
- Mark every other page `<meta name="robots" content="noindex">`, or give it the canonical URL of the clean page. Don't use `Disallow` in `robots.txt` to keep a page out of search results.
- The build generates `sitemap.xml` from the site's pages. Don't edit it by hand, and don't use the build date as `lastmod`.
- Take the site's title and description from the messaging kit, `docs/product/messaging.md` in wintermuted/corpo. If you change one here, change the kit too. Don't add ratings, reviews, user counts or download counts to the structured data.
- Keep `robots.txt`'s `Content-Signal` line as the standard gives it, and don't block a crawler, unless the owner changes the policy.
- Keep the `workers.dev` rule in `_headers`, which keeps previews out of search results.

<!-- End search instruction snippet -->

In this repository the build writes `robots.txt` and `sitemap.xml` from `packages/app/src/search.ts`, whose `SEARCH_ROUTES` lists every route in `packages/app/src/app/App.tsx` as indexable or left out, with a reason. Add each new route there; `search.spec.ts` fails on a route it doesn't know. [docs/deployment.md](../docs/deployment.md#search-engines) has the rest.

## Testing and validation

Tests use Vitest and React Testing Library, colocated as `*.spec.ts(x)` or
`*.test.tsx`, with `describe`/`test` and `toStrictEqual()` for objects. Add focused
tests for behavior you change. Run only the affected package once, for example:

```bash
npx nx run @game-of-life/core:test
npx nx run @game-of-life/util:test
```

UI-controls integration tests live in app (`npx nx run @game-of-life/app:test`).
CI owns install, lint, format, typecheck, build, and the full matrix; do not run
them locally unless asked. Do not use watch mode in automation.

After any `npm install` or dependency change, run `npm run lockfile:normalize` before
committing; this machine's npm can write a private registry mirror's URLs into
lockfiles, and CI rejects lockfiles that resolve from any other registry.
