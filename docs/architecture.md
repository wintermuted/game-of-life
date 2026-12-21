# Architecture

[Back to README](../README.md) | [Development](development.md)

## Project background

The project began as a succinct example of TypeScript programming, an opportunity
to demonstrate [Big O notation](https://en.wikipedia.org/wiki/Big_O_notation),
and a way to learn HTML5 Canvas.

The game rules use a dictionary-based implementation and are backed by unit tests
and common still-life and oscillator patterns. The core implementation is in
[`game.ts`](../packages/core/src/core/game.ts); the
[`Game` class](../packages/core/src/class/Game.ts) starts and steps simulations.
UI performance can degrade with large grids.

## Application and package boundaries

This is an **Nx monorepo** with npm workspaces. The canonical application is
`packages/app/src/`. Reusable React components live in `packages/ui*`; these
are libraries, not apps. The historical top-level `src/` tree has been removed.
Use root scripts or Nx targets rather than the deprecated root Vite entry.

| Package                       | Responsibility                                                                                                                                                                                                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@game-of-life/core`          | Pure TypeScript game rules, Grid state, pattern definitions (oscillators, still lifes, spaceships, methuselahs), and engine types. No UI frameworks.                                                                                                                                                     |
| `@game-of-life/app`           | Vite/React startup, routes/pages, assets, translations, persisted theme preferences, and simulation orchestration. Composes all UI libraries with API/util/core and loads the theme stylesheet.                                                                                                          |
| `@game-of-life/ui`            | Shared primitives, disclosure composition, segmented controls, language/palette selectors, palette types/constants, and controlled `ThemeModeProvider`. No engine or feature-package dependencies beyond i18n.                                                                                           |
| `@game-of-life/ui-grid`       | `Grid`, `CanvasGrid`, `GridSquares`, `GridMinimap`, cell-color helpers, and engine-free canvas geometry/hit-testing/cell drawing in `src/canvas.ts`. Exports grid CSS as `@game-of-life/ui-grid/style.css`. Depends on ui/core/util, not controls.                                                       |
| `@game-of-life/ui-patterns`   | Pattern previews, selectors, standard/custom inputs, cards, source/metadata badges, and information panels. Depends on ui/core, not grid or controls.                                                                                                                                                    |
| `@game-of-life/ui-controls`   | `GridControls`, `RulesPanel`, playback/edit tools, drawing colors, stamps, and simulation metrics. Depends on ui-patterns/ui/core; translated integration tests live in app.                                                                                                                             |
| `@game-of-life/api`           | Browser-backed boards, template names, recents, favorites, forks, and profile. Owns local/session storage selection and migration, preserving storage keys and synchronous APIs; no HTTP server. Depends on util/core.                                                                                   |
| `@game-of-life/i18n`          | Shared internationalization mechanics: i18next setup, language detection, `<html lang>`/`dir` sync, `Intl` formatters and the pseudo-locale generator. No catalogs, no engine or feature imports. See [Internationalization](internationalization.md).                                                   |
| `@game-of-life/util`          | Grid encoding/decoding, URL state, coordinate/viewport translation, generation speed, and relative-time helpers. Depends only on core and Lodash; no React or theme dependencies.                                                                                                                        |
| `@game-of-life/pixel-art-app` | Standalone Pixel Art Builder (Vite/React, Wintermuted UI). Pure document/PNG domain plus browser storage; uses only `@game-of-life/ui-grid/canvas`, never Life types or the simulator. Not deployed to Pages. Also served as a worktree-local Copilot canvas by `.github/extensions/pixel-art-builder/`. |
| `@game-of-life/storybook`     | Standalone React/Vite product component catalog with generated docs, controls, and accessibility inspection. Hosts existing styles/translations without mounting app or persistence.                                                                                                                     |

Import components, shared functions, and types through their owning package's
public entry point, not through a UI umbrella. App imports all four UI libraries.
Libraries must not import app; UI libraries must not import API.
Feature bundles externalize sibling libraries so components share one theme context.
App tests exercise translated components through public exports; standalone library
tests do not import app's translation configuration.

Base UI receives theme state and translation initialization from its host. It
does not own startup, routes, assets, API calls, or preference persistence, and
does not re-export feature components or a stylesheet. React and translation
frameworks are peer dependencies. UI libraries may import `@game-of-life/i18n`
for formatters, but never an app's catalogs; each app owns its catalogs and
passes them to `setupI18n`.

## Shared design system

App, base ui, and ui-controls consume the nine generic components from published
`@wintermuted/ui-react` (1.1.0 or later), styled by `@wintermuted/ui-theme`
(1.0.2 or later). Toggle groups, facets, sortable headers, stat cards, ranked bars,
toasts, color pickers, number steppers, and language selectors are owned upstream.
Translations, palette/default mapping, color drafts, routing, persistence, and
notification timing stay in local adapters.

App loads the theme stylesheet once; there is no separate staging package or
stylesheet. Diagnostics explicitly use compact stat cards. Playground and pattern
panels use upstream Tabs with conditionally mounted content, preserving draft,
help, and disclosure resets on tab changes.

`DisclosureSection` is a product layout adapter around upstream Accordion.
Its optional Rules lock action is a separate sibling button before the content
in keyboard order, so locking (including the disabled unsaved-board state)
never opens or closes the disclosure. Product workflow stories remain local;
generic Tabs documentation belongs upstream. Existing local Dialog, Menu,
and Tooltip are unchanged.

## TypeScript composite builds

The project uses TypeScript
[project references](https://www.typescriptlang.org/docs/handbook/project-references.html)
for incremental builds, IDE performance, and clear dependency boundaries:

- Root `tsconfig.json` references core, util, API, and the four UI libraries.
- Library configurations use `composite: true`, declare references to their library dependencies, and emit JavaScript and declarations to `dist/`.
- UI libraries emit declarations with TypeScript and ES modules with Vite; ui-grid also emits a stylesheet.
- App uses `noEmit` and source aliases for workspace imports, then bundles with Vite.
- Vite/Vitest resolve workspace libraries from source in development and tests; direct tests do not require prebuilt libraries.

## Optional identity server

The [local identity BFF](../packages/server/docs/local-identity.md) runs
independently with PostgreSQL and the shared Player Character provider.
Its development-only React integration adds account navigation, session feedback,
sign-in, provider-confirmed logout, and explicit private account-board save/list/load.
It supports confirmed deletion and selected browser-board copies with optimistic
revisions and idempotent import receipts while preserving anonymous play,
browser-local board APIs, and static deployment.

Identity remains disabled for Pages, Storybook, and production previews.
Account storage in that local harness uses local PostgreSQL; browser boards are
never automatically imported or synchronized. The separate
[hosted-development rollout plan](plans/hosted-development-rollout.md) tracks
infrastructure, database/enrollment CI gates, deployment and hosted
acceptance as distinct gates. See its [companion ADRs](adr/README.md) for resource
ownership, CI approvals and credential custody, and the
[hosted runbook](../packages/server/docs/hosted-development.md) for existing
runtime contracts. Successful infrastructure CI is not evidence that the
authenticated application is deployed or ready.

See the local identity guide for explicit setup and the read-only provider secret
required by CI. Server validation and real-provider browser E2E have separate
workflows; the browser coverage badge reports unit coverage for the existing
browser/game packages.
