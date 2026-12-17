---
applyTo: 'packages/core/**'
---

# Core engine

- Keep core pure and framework-free. Engine functions return new objects and must
  never mutate their input grid, rules, or pattern data.
- `LifeGrid` is sparse: keys are `"x,y"` strings (negative values allowed, no
  spaces) and values are live-cell hex colors such as `#22c55e`. Dead cells are
  absent. Build grids with `createLifeGrid`/`createLiveCell` and test cells with
  `isLiveCell`/`getCellColor` from `src/core/cells.ts`.
- `calculateNextGeneration(grid, rules)` in `src/core/game.ts` applies `GameRules`
  toggles, or a `lifeLikeProfile` (B/S neighbor lists) for alternative rulesets.
  Add rulesets to `RULESETS` with a stable `id`; do not change standard B3/S23
  behavior to implement a variant.
- Species tie-break births use `Math.random`; stub it in tests that cover ties.
- A pattern's `name` in `src/data/patterns.ts` is a link key (`?catalog=` URLs and
  fork parent titles). Do not rename it without a compatibility plan; descriptions,
  tags, and reference URLs are safe to edit.
- Rule `name` and `description` strings are also asserted by app `RulesPanel`
  tests; update those tests in the same change.
- Unit tests sit beside the module (`src/core/*.spec.ts`); known-pattern behavior
  (still-life stability, oscillator period, spaceship travel) lives in
  `src/core/tests/`. Run `npx nx run @game-of-life/core:test`.
