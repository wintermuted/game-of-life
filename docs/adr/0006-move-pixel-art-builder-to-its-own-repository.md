# 0006: Move the Pixel Art Builder to its own repository

- Status: Accepted
- Date: 2026-12-22
- Supersedes: None
- Superseded by: None

## Context

The Pixel Art Builder lived in this monorepo as `packages/pixel-art-app`, with
its Copilot canvas extension in `.github/extensions/pixel-art-builder/`. It was
never part of the Game of Life app or its deployment: it shared only the
engine-free canvas helpers from `@game-of-life/ui-grid/canvas` and the i18next
setup from `@game-of-life/i18n`. Keeping it here added a project to Nx change
detection, CI routing, the accessibility and pseudo-locale jobs, and the
repository's documentation and instructions, and tied its releases and tooling
to the game's.

## Decision

The Pixel Art Builder moves to
[wintermuted/pixel-art-builder](https://github.com/wintermuted/pixel-art-builder),
with its history, and is removed from this repository along with its canvas
extension, CI routing and documentation.

- The new repository copies the `ui-grid` canvas helpers and the `i18n` package
  into its own `src/lib/` and maintains them independently. Neither repository
  depends on the other.
- The app sits at the new repository's root. Its Vite dev server serves only the
  app's HTML entries, `src/` and `node_modules`, so the canvas's `pixel-art/`
  artwork stays unreadable over HTTP as it was here.
- `@game-of-life/ui-grid/canvas` and `@game-of-life/i18n` stay in this repository
  for the Game of Life app.

## Alternatives considered

- **Publish `ui-grid/canvas` and `i18n` as npm packages** and depend on them
  from the new repository. This avoids duplication but needs a publishing
  pipeline and versioning here first, for about 130 lines of canvas helpers and a
  small i18n setup.
- **Keep the app in this monorepo.** This keeps one copy of the shared code but
  leaves the unrelated app in this repository's CI, docs and instructions.

## Consequences

- Fixes to the canvas helpers or the i18n setup must be copied by hand if both
  repositories need them.
- This repository's CI no longer builds, tests or runs browser checks for the
  Pixel Art Builder; the new repository's own CI does.
- The Pixel Art Builder Copilot canvas is available only in worktrees of the new
  repository.
- [0005](0005-shared-internationalization-package.md) still describes the
  `@game-of-life/i18n` package, which now serves only the Game of Life app here.
