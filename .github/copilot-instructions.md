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
