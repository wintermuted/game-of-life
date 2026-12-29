# Development

[Back to README](../README.md) | [Architecture](architecture.md)

## Prerequisites

Use Node.js 26 LTS. The root `.nvmrc` holds the major line (`26`) and is the only
pin: CI, the server images and `engines` all follow it, as set by the
[Node version policy](https://github.com/wintermuted/corpo/blob/main/docs/adr/0002-node-version-policy.md).
Type definitions (`@types/node`) match the same line (`^26`).

npm only runs the install scripts that `allowScripts` in the root `package.json`
approves, and `.npmrc` sets `strict-allow-scripts=true`, so `npm ci` fails on a
dependency whose install script nobody has reviewed. Approve a build tool by name
with `npm install-scripts approve --no-allow-scripts-pin <name>`, or deny a script
the build doesn't need with `npm install-scripts deny <name>`. `fsevents` is denied
by hand because it only installs on macOS; keep that entry if
`npm install-scripts prune` drops it. `workerd`, which Wrangler installs, is denied
too: its script only checks for the platform's binary, which npm already installs
as an optional dependency, and `wrangler dev` runs without it.

When a security fix is blocked because a parent package pins a vulnerable
transitive dependency, upgrade the parent if a release allows the fix. Otherwise
add an `overrides` entry scoped to that parent in the root `package.json`. JSON has
no comments, so add a line to the `"//"` array that names the parent and the
advisory and says when to remove the override.

TypeScript is held at 6.0.3 because Nx 24 dependency discovery still requires the
compiler API removed in TypeScript 7 (`readConfigFile`). All dependencies,
including the published Wintermuted theme, install from npm; no sibling theme
checkout is required.

Run commands from the repository root:

```bash
npm ci
npm run dev
```

## Available commands

| Command                      | Purpose                                                          |
| ---------------------------- | ---------------------------------------------------------------- |
| `npm run dev` / `npm start`  | Start the application development server.                        |
| `npm run storybook`          | Start the product component library at http://127.0.0.1:6006.    |
| `npm run build`              | Build all packages, including the component catalog.             |
| `npm run build:ui`           | Build the four UI libraries and their dependencies.              |
| `npm run build:app`          | Build app and its library dependencies.                          |
| `npm run build:storybook`    | Build the static component catalog.                              |
| `npm test`                   | Run workspace tests.                                             |
| `npm run test:watch`         | Run app tests in watch mode.                                     |
| `npm run test:ui`            | Open the app's Vitest UI.                                        |
| `npm run test:coverage`      | Reproduce aggregate browser/game unit coverage.                  |
| `npm run test:a11y`          | Run the Storybook, page and keyboard accessibility checks.       |
| `npm run test:pseudo-locale` | Load every page in the `en-XA` and `en-Arab` pseudo-locales.     |
| `npm run lint`               | Lint packages and Storybook with Oxlint, and CSS with Stylelint. |
| `npm run lint:css`           | Check stylesheets for physical CSS with Stylelint.               |
| `npm run typecheck`          | Typecheck every package with `tsc --noEmit`.                     |
| `npm run format`             | Format supported repository files with Oxfmt.                    |
| `npm run format:check`       | Check formatting without modifying files.                        |
| `npm run preview`            | Preview the production app build.                                |

CI owns clean installation, Oxlint, Stylelint, Oxfmt checks, package builds/typechecks,
and workspace tests on the `.nvmrc` Node line. Local lint, typecheck, and build runs are not
required for this workflow.

## Nx commands

Use Nx directly for package-specific tasks or the project graph:

```bash
npx nx run @game-of-life/core:build
npx nx run @game-of-life/core:test
npx nx run @game-of-life/app:dev
npx nx run @game-of-life/ui:test
npx nx run @game-of-life/ui-grid:test
npx nx run @game-of-life/ui-patterns:test
npx nx run @game-of-life/api:test
npx nx run @game-of-life/util:test
npx nx run-many --target=test --all
npx nx run-many --target=build --all
npx nx graph
```

## Code organization

See [Architecture](architecture.md) for all package responsibilities and import rules.
The main source locations are:

| Location                        | Contents                                                                                       |
| ------------------------------- | ---------------------------------------------------------------------------------------------- |
| `packages/core/src/core/`       | Game rules and calculations.                                                                   |
| `packages/core/src/class/`      | Game class.                                                                                    |
| `packages/core/src/data/`       | Pattern definitions.                                                                           |
| `packages/core/src/interfaces/` | Engine types; exported through `src/index.ts`.                                                 |
| `packages/api/src/`             | Browser storage, public service APIs, and record types.                                        |
| `packages/util/src/`            | Coordinate, URL state, generation speed, and relative-time helpers.                            |
| `packages/ui/src/`              | Shared components, palette constants, `ThemeContext.tsx`, and public exports.                  |
| `packages/ui-grid/src/`         | Grid rendering, minimap, cell colors, and grid CSS.                                            |
| `packages/ui-patterns/src/`     | Pattern previews, selectors, inputs, and compositions.                                         |
| `packages/ui-controls/src/`     | Game controls, rules, and diagnostics.                                                         |
| `packages/app/src/app/`         | Routes, pages, orchestration, and app-owned persistence.                                       |
| `packages/app/src/i18n/`        | Translation configuration and resources (see [Internationalization](internationalization.md)). |
| `packages/i18n/src/`            | Shared i18next setup, formatters and pseudo-locale generator.                                  |
| `tools/i18n/`                   | Catalog check and pseudo-locale page helper copied from corpo.                                 |
| `packages/app/src/index.tsx`    | App entry point.                                                                               |
| `packages/app/public/`          | Static assets, including the app icon.                                                         |
| `packages/storybook/src/`       | Product component stories.                                                                     |

Libraries have their own package/TypeScript configurations and compiled `dist/`
output. UI Vite configurations build/test libraries, not app servers; app uses
`packages/app/vite.config.mts`. Root `package.json`, `tsconfig.json`, and `nx.json`
define the workspace, project references, and task orchestration.

## Linting and formatting

Oxlint uses shared `.oxlintrc.json` from every package/Nx lint entry point.
It preserves recommended JavaScript/TypeScript rule intent, React Hooks checks,
refresh export checks, underscore-unused exemptions, and test-only explicit-any
exceptions. Core rules cover the former TypeScript-specific array-constructor,
loss-of-precision, and unused-variable rules.

Former duplicate-argument, octal-literal, and `new Symbol` checks are covered
by parser/compiler diagnostics rather than standalone rules. Oxfmt handles extra
semicolons and mixed indentation, preserves single-quoted code, uses two-space
indentation and LF endings, and excludes generated outputs and the npm lockfile.

`.oxlintrc.json` extends `.oxlintrc.jsdoc.json`, so every package lint also
requires the doc comments described in the
[JSDoc standard](https://github.com/wintermuted/corpo/blob/main/jsdoc/STANDARD.md).
Packages without an Nx lint target, such as `packages/server`, are covered by the
CI tooling job, which runs the JSDoc rules alone across the whole repository:

```bash
npx oxlint -c .oxlintrc.jsdoc.json -A all --max-warnings 0 --ignore-pattern 'tools/fixtures/**' .
```

The same job runs `tools/*.test.mjs`, which fails if a plugin upgrade stops a
rule from reporting its fixtures, or if a stylesheet or inline style in
`packages/` uses a `--wm-` custom property that `@wintermuted/ui-theme` doesn't
define. Browsers drop a declaration whose `var()` names an undefined property,
so a mistyped or invented token would otherwise lose its color or shadow
without any error.

## Accessibility

The apps and component library target WCAG 2.2 Level AA. Oxlint's `jsx-a11y`
rules come from the shared `.oxlintrc.a11y.json`, and browser checks run with
`npm run test:a11y` after `npx playwright install chromium`. See
[Accessibility](accessibility.md) for what's checked, CI, the checks badge and
known limitations.

## Internationalization

`.oxlintrc.json` also extends `.oxlintrc.i18n.json`, whose `react/jsx-no-literals`
rule fails lint on text in JSX that isn't in a catalog, and whose
`wintermuted-i18n/active-locale` rule, from `tools/i18n-plugin.mjs`, fails it on dates
and numbers formatted without the active locale. Stylelint fails on physical CSS, such
as `margin-left`, through `.stylelintrc.json`, which extends the shared
`.stylelintrc.i18n.json`. The CI tooling job runs it with `npm run lint:css`. The app
has a Playwright pass that loads every page in the `en-XA` and `en-Arab` pseudo-locales,
which format dates and numbers unlike `en-US` so a hard-coded `en-US` value fails it:

```bash
npx playwright install chromium
npm run test:pseudo-locale
```

See [Internationalization](internationalization.md) for the catalogs, the checks, how
to fix what the pass reports, and what isn't translated yet.

## File size and responsibility boundaries

Keep authored source and test files at **500 total lines or fewer**, counting
blank lines and comments. Prefer cohesive components, domain hooks, and pure
helpers. Do not compress formatting or move a monolith into another file to meet
the limit.

Oxlint's `max-lines` enforces this for JavaScript/TypeScript across all nine
browser/game and Storybook packages in CI, retaining zero-warning gates.
CSS/SCSS, JSON, and YAML size guidance is review-enforced.

Shared `.oxlintrc.json` has no file-size exceptions. Grid orchestration, minimap
geometry/controls, and canvas drawing have separate responsibilities. The profile
board gallery is a separate view, and each locale composes its play-page
dictionaries from a sibling module without changing translation keys.
Do not add directory-wide exemptions or inline suppressions.

The existing `packages/app/src/app/styles/App.css` (4,124 lines) is a deferred,
review-enforced stylesheet exception, not covered by Oxlint. There is no blanket
data/test exemption. `max-lines-per-function` is not enabled; function-length
policy is separate from file-length policy.

## GitHub Copilot App

Review and accept `.github/github-app.yml` in the app to enable its scripts.
**Setup** runs automatically on session creation and can run manually. It requires
supported Node.js and npm, and runs `npm ci` at the workspace root, including the
published theme package.

**Run** starts Vite with `npm run dev`. The app detects Vite's local URL, at the
domain root unless `VITE_BASE_URL` sets a base path, and opens it in the
integrated browser.

## Copilot instructions and evals

Repository-wide agent guidance lives in `.github/copilot-instructions.md`;
package-specific rules live in `.github/instructions/*.instructions.md` with an
`applyTo` glob. Do not add `.github/copilot-instructions.md` files inside
packages: only Copilot CLI discovers nested copies. Cloud agent setup runs
`.github/workflows/copilot-setup-steps.yml`. Measure instruction changes with the
suite in [`evals/`](../evals/README.md), which runs on corpo's shared agent-eval
runner.
