# Accessibility

[Back to README](../README.md) | [Development](development.md)

The Game of Life app, the Pixel Art Builder and the product component library
target [WCAG 2.2](https://www.w3.org/TR/WCAG22/) Level AA. This follows the
wintermuted accessibility standard, `accessibility/STANDARD.md` in
[wintermuted/corpo](https://github.com/wintermuted/corpo).

Automated checks find only some barriers. Passing them doesn't make a page
accessible, so the manual checks under [What isn't covered](#what-isnt-covered)
still apply before a public release.

## What's checked

| Check     | What it covers                                                                                                                                                                           | Where it runs                                                                     |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Lint      | The 27 `jsx-a11y` rules in `.oxlintrc.a11y.json`, in every package with JSX.                                                                                                             | `npm run lint` and each package's `lint` target; the CI lint job.                 |
| Storybook | Every story renders in headless Chromium. An axe violation, a render error or a failing `play` function fails the story's test, because `preview.tsx` sets `a11y.test: 'error'`.         | `@game-of-life/storybook:a11y`; the CI **Accessibility** job.                     |
| Pages     | axe with the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa` tags on every page reachable without signing in, in light and dark themes. Any violation fails.                   | `@game-of-life/app:a11y` and `@game-of-life/pixel-art-app:a11y`; the same CI job. |
| Keyboard  | On the play page: pan, zoom and recenter shortcuts, Start and Pause, the mini map buttons, Tab leaving the board area, and board shortcuts staying inactive behind the shortcuts dialog. | `@game-of-life/app:a11y`; the same CI job.                                        |

The page checks cover these views:

- **Game of Life:** landing, pattern selection, the play board in play and edit
  modes, the keyboard shortcuts dialog, Explore in card and table views, About,
  Profile, Settings, and the signed-out account, My boards and sign-out pages.
  The static build has no sign-in, so account pages show their signed-out state.
- **Pixel Art Builder:** the editor, the Examples and Combine tabs, an animated
  example, the New pixel art and spritesheet import dialogs, and the asset credits
  page.

The page checks run against each app's production build, served by Vite preview.
They emulate reduced motion and set each theme before the page loads.

### CI

The **Accessibility** job in `Validate Workspace` runs when change detection
marks the app, the Pixel Art Builder or the component library as affected,
including through a library they import. It runs in the lockfile's
`mcr.microsoft.com/playwright` image, which already has Chromium and its system
libraries, and runs the `a11y` target of each affected project. The **CI** check
requires it to pass. Lint runs for every affected package in the existing lint job.

A Playwright update in `package-lock.json` must also update the image tag in
`.github/workflows/run-tests.yml` and `.github/workflows/identity-e2e.yml`;
`.github/scripts/playwright-image.spec.cjs` fails until they match, and each job
checks that its image has the lockfile's Chromium before using it.

### Lint configuration

`.oxlintrc.a11y.json` is shared across wintermuted repositories. Keep it
byte-identical to the corpo copy; `.oxlintrc.json` extends it. Put
repository-specific settings in `.oxlintrc.json`:

- `settings.jsx-a11y.components` maps the Wintermuted `Button` and `Input`
  components to their native elements.
- `control-has-associated-label` searches 4 levels deep, so table cells whose
  link or button text is nested inside a wrapper aren't reported.
- `label-has-associated-control` searches 3 levels deep and accepts either a
  nested control or `htmlFor`.

## Run the checks locally

Install Chromium for Playwright once:

```bash
npx playwright install chromium
```

Then run all browser checks, or one project's:

```bash
npm run test:a11y
npx nx run @game-of-life/storybook:a11y
npx nx run @game-of-life/app:a11y
npx nx run @game-of-life/pixel-art-app:a11y
```

The app and Pixel Art Builder targets build first. A failure lists each axe rule,
its help link and the selectors of the failing elements. Storybook failures link
to the failing story; open it with `npm run storybook` and use the
Accessibility panel. Lint runs with `npm run lint`.

## Adding pages and components

- Add each new page or dialog to the page list in `packages/app/e2e/a11y.e2e.mjs`
  or `packages/pixel-art-app/e2e/a11y.e2e.mjs`.
- Give each new component a story so the Storybook check tests it. Wrap the
  render function of a controlled component's story in `withLiveArgs`, because
  Storybook's `useArgs` has no effect when Vitest runs the stories.
- Don't turn off a lint rule, a story's a11y test or an axe rule to make CI
  pass. Fix the barrier, or scope an exclusion as narrowly as possible, with a
  comment that gives the reason and links an issue labeled `accessibility`.

## What isn't covered

The automated checks don't cover:

- Screen reader output and announcements, including live updates such as the
  generation count.
- Focus visibility and a logical focus order. The keyboard test only checks that
  controls can be reached and used.
- 200% zoom, 320 px reflow, text spacing and orientation.
- Motion. The page checks run with reduced motion, so they don't check the app
  without it.
- Colors drawn on a canvas, such as cells, grid lines and palettes. axe can't
  read canvas pixels.
- Pages that need a signed-in account or the identity server, and the Pixel Art
  Builder's Copilot canvas page (`canvas.html`).
- The Spanish translations, except in the stories that use them.
- Hover and drag interactions that the tests don't perform.

Check these by hand before a public release: keyboard-only use, a screen reader,
200% zoom and 320 px reflow, reduced motion, and contrast in every theme.

## Known gaps

- **The Game of Life board is pointer-only.** The canvas has no accessible name
  or text alternative, and keyboard users can't select a cell, paint or erase
  cells, stamp a pattern or open the board's context menu to insert one. They
  can pan, zoom, recenter and run the simulation, choose a pattern from the
  catalog, and load one as text from the diagnostics panel.
