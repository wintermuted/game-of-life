# Conway's Game of Life

TypeScript Nx monorepo (npm workspaces) for a Vite/React 19 Game of Life app, its
component libraries, a Pixel Art Builder, and an optional hosted identity server.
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
- To write an ADR, copy the [ADR template](https://github.com/wintermuted/corpo/blob/main/adr/template.md) to `docs/adr/NNNN-kebab-case-title.md` using the next unused four-digit number, set `Status: Proposed`, and add it to the index in `docs/adr/README.md`.
- Do not rewrite accepted ADRs. To change direction, add a new ADR that supersedes the old one, and update the old ADR's `Status`, `Date` and `Superseded by` metadata and the index.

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
  - `@example` only when the way to call it isn't obvious.
  - `@deprecated Use {@link Replacement} instead.` on anything callers should stop using.
  - Don't use `@type`, `@typedef`, `@property`, `@default`, `@template` or other tags that repeat what TypeScript knows.
- Overloads: comment each overload signature, not the implementation.
- React: comment the component with what the user sees or can do, and document every prop on its props type. Don't write `@param props` or `@returns` on a component.
- Existing comments: keep accurate ones, fix wrong or out-of-date ones, and remove `{type}` annotations.
- When the task is to add doc comments to existing code, change comments only: no code changes, renames or formatting changes. Mention any bugs you find in the pull request description instead of fixing them.
- Check the files you changed with `npx oxlint -c .oxlintrc.jsdoc.json -A all <path>`, or `npx eslint -c eslint.jsdoc.config.js <path>` in repositories that lint with ESLint, and add any missing comments it reports.

## Accessibility

This repo follows the wintermuted accessibility standard: WCAG 2.2 Level AA, described in `accessibility/STANDARD.md` in wintermuted/corpo.

- Keep the shared accessibility lint config (`.oxlintrc.a11y.json`, or `eslint.a11y.config.js` in ESLint repos) identical to the corpo copy. Put repo-specific component mappings and rule options in this repo's own lint config.
- Don't turn off a jsx-a11y rule, a Storybook a11y test or an axe rule to make CI pass. Fix the barrier, or scope the exclusion as narrowly as possible with a reason and a link to an issue labeled `accessibility`.
- Give every new page a Playwright axe check. Where this repo has Storybook, give every new component a story so the a11y addon tests it.
- Passing the automated checks doesn't prove a page is accessible. Before a public release, still check keyboard-only use, a screen reader, 200% zoom and 320px reflow, reduced motion, and contrast in every theme.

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
