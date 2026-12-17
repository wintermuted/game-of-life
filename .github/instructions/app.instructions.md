---
applyTo: 'packages/app/**'
---

# App package

- App composes the UI libraries; reusable components belong in their owning
  `packages/ui*` package, while pages, routes, and orchestration stay in
  `src/app/components/` (play-page modules under `playground/`, catalog under
  `explore/`).
- Keep engine rules in `@game-of-life/core` and browser storage in
  `@game-of-life/api`; components call them and must not reimplement them.
- Add every user-visible string in both English and Spanish in
  `src/i18n/locales/` with matching keys; do not rename existing keys.
- Shareable URLs (`pattern`, `catalog`, `board`, `ruleset` query parameters) are
  public links. Preserve their meaning and existing values.
- Translated integration tests for `@game-of-life/ui-controls` and
  `@game-of-life/ui-patterns` live here. Run
  `npx nx run @game-of-life/app:test` and use fake timers for simulation timing.
- `src/app/styles/App.css` is a known review-enforced size exception; do not grow
  it for new features—prefer theme classes or a scoped stylesheet.
