# Accessibility

[Back to README](../README.md) | [Development](development.md)

The Game of Life app and the product component library
target [WCAG 2.2](https://www.w3.org/TR/WCAG22/) Level AA. This follows the
wintermuted accessibility standard, `accessibility/STANDARD.md` in
[wintermuted/corpo](https://github.com/wintermuted/corpo).

Automated checks find only some barriers. Passing them doesn't make a page
accessible, so the manual checks under [What isn't covered](#what-isnt-covered)
still apply before a public release.

## What's checked

| Check     | What it covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Where it runs                                                     |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Lint      | The 27 `jsx-a11y` rules in `.oxlintrc.a11y.json`, in every package with JSX.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `npm run lint` and each package's `lint` target; the CI lint job. |
| Storybook | Every story renders in headless Chromium. An axe violation, a render error or a failing `play` function fails the story's test, because `preview.tsx` sets `a11y.test: 'error'`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `@game-of-life/storybook:a11y`; the CI **Accessibility** job.     |
| Pages     | axe with the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa` tags on every page reachable without signing in and on the keyboard shortcuts dialog over About and the play page, in light and dark themes. Any violation fails. Over the board, the dialog's panel must be opaque.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `@game-of-life/app:a11y`; the same CI job.                        |
| Titles    | Every page reachable without signing in has its own title, as does a path with no page. The board editor's title names its board, and titles follow client-side navigation and a language change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `@game-of-life/app:a11y`; the same CI job.                        |
| Keyboard  | On the play page: pan, zoom and recenter keys, Start and Pause, mini map buttons, Tab past the board, keys inactive behind the shortcuts dialog, and cursor painting and stamping. The shortcuts dialog keeps Tab and Shift+Tab inside it, makes the page behind it inert, and closes on Escape.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `@game-of-life/app:a11y`; the same CI job.                        |
| Tooltips  | The play board's tooltips reach 4.5:1 in light and dark, stay while the pointer moves onto them, even slowly across the mini map from Pan down or Maximize board, and hide on Escape without moving the pointer or focus. At 1280 × 800 and 320 × 740 in English and Spanish, the mini map's zoom row tooltips stay on the board clear of Pan down. At 1280 × 800, 1024 × 700 and 320 × 740 in English and Spanish, none of the mini map's tooltips leaves the board or the window, wraps to more than two lines or covers another of its buttons. At 1280 × 800 and 320 × 740 in English and Spanish, the toolbar's tooltips stay on the board on at most two lines in play and edit mode. Where a tooltip covers a button, as the toolbar's can on a 320 px board, the first press on the tooltip reaches the button. | `@game-of-life/app:a11y`; the same CI job.                        |
| Board     | At 320 × 740 in English and Spanish and on a 412 × 915 phone, no control on the play board reaches past its edges or sits under another in play or edit mode, and the draw color picker opens inside it. axe's `target-size` rule runs there and on a saved board's editor on desktop. From 320 × 740 to 1280 × 720, including 1024 × 576, 1024 × 700 and 1059 × 700, where Play's side panels leave the board narrow, the board's toolbar, coordinate readout and mini map stay apart and on the board in play and edit mode, and Center view and Maximize board stay uncovered when focused at 1024 and 1059 px.                                                                                                                                                                                                      | `@game-of-life/app:a11y`; the same CI job.                        |
| Menus     | The stamp menu's category list opens inside the board: beside the menu on a wide board, and inside the menu, under its filter button, on a narrow one. At 320 × 740 in English and Spanish, on a 412 × 915 phone, and at 1024 × 768 and 1280 × 800.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `@game-of-life/app:a11y`; the same CI job.                        |
| Scrolling | About and the play page scroll to their last text with the mouse wheel at 320 × 256, which is a 1280 × 1024 window at 400%, and with touch swipes on a 412 × 915 phone. Home's showcase links and Next are fully in view when focused at 320 × 256.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `@game-of-life/app:a11y`; the same CI job.                        |
| Contrast  | Home's showcase name, links and pattern counter reach 4.5:1 over every color its board draws, which are empty and live cells and the axes over them, in light and dark themes. The test paints the board each color and measures the pixels behind the text.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `@game-of-life/app:a11y`; the same CI job.                        |
| Header    | On a 360 × 740 and a 320 × 640 phone, in English and Spanish, the play page's board header shows the whole board title, for a new board in edit mode and for a pattern in play mode.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `@game-of-life/app:a11y`; the same CI job.                        |

The page checks cover these views:

- **Game of Life:** landing, pattern selection, the play board in play and edit
  modes, the keyboard shortcuts dialog, Explore in card and table views, About,
  Profile, Settings, and the signed-out account, My boards and sign-out pages.
  The static build has no sign-in, so account pages show their signed-out state.

The page checks run against the app's production build, served by Vite preview.
They emulate reduced motion and set each theme before the page loads.

### CI

The **Accessibility** job in `Validate Workspace` runs when change detection
marks the app or the component library as affected,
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
```

The app target builds first. A failure lists each axe rule,
its help link and the selectors of the failing elements. Storybook failures link
to the failing story; open it with `npm run storybook` and use the
Accessibility panel. Lint runs with `npm run lint`.

## Adding pages and components

- Add each new page to `PAGES` in `packages/app/e2e/routes.mjs` and its title
  to `TITLES` in `packages/app/e2e/page-titles.e2e.mjs`, and each new menu,
  dialog or panel that opens after the page loads to `STATES` in `routes.mjs`,
  which the axe and pseudo-locale checks open on a desktop and on a phone. Give
  the page's route a heading key in `PAGE_HEADINGS`
  (`packages/app/src/app/components/usePageTitle.ts`), or its title says the
  page wasn't found.
- Build a dropdown menu on `<details>` with `useDetailsMenu` from
  `@game-of-life/ui`, so it closes when focus moves outside it, when a pointer is
  pressed outside it, and on Escape, which returns focus to its button.
- Let a new page scroll with the document, as described under
  [Scrolling and zoom](#scrolling-and-zoom), and check that it scrolls to its end
  at 320 × 256 and on a phone.
- Give text over a board, like Home's showcase, a surface of its own, such as
  `wm-card` or `wm-badge`, so its contrast doesn't depend on the cells behind
  it. axe can't see the board, so add the text to
  `packages/app/e2e/landing-contrast.e2e.mjs` or a test like it.
- Give each new component a story so the Storybook check tests it. Wrap the
  render function of a controlled component's story in `withLiveArgs`, because
  Storybook's `useArgs` has no effect when Vitest runs the stories.
- Don't turn off a lint rule, a story's a11y test or an axe rule to make CI
  pass. Fix the barrier, or scope an exclusion as narrowly as possible, with a
  comment that gives the reason and links an issue labeled `a11y`.

## What isn't covered

The automated checks don't cover:

- Screen reader output and announcements, including live updates such as the
  generation count.
- Focus visibility and a logical focus order. The keyboard test only checks that
  controls can be reached and used.
- 200% zoom, 320 px reflow, text spacing and orientation. The scrolling tests
  check only About, the play page and Home's showcase, and the board tests
  check only the play board's controls.
- Motion. The page checks run with reduced motion, so they don't check the app
  without it.
- Colors drawn on a canvas, such as cells, grid lines and palettes. axe can't
  read canvas pixels, so only the text over Home's showcase board is measured
  against them.
- Pages that need a signed-in account or the identity server.
- The Spanish translations, except in the stories that use them.
- Hover and drag interactions that the tests don't perform.

Check these by hand before a public release: keyboard-only use, a screen reader,
200% zoom and 320 px reflow, reduced motion, and contrast in every theme.

## The board from the keyboard

The Game of Life board is one tab stop with the `application` role, named
"Game board". Its description gives the generation, the live cell count, the
cursor's cell and the keys below. While the board has focus:

- Arrow keys move a cell cursor, 10 cells at a time with Shift, and pan the view
  to keep it visible. If the view pans away from the cursor, the cursor stays on
  the nearest visible cell.
- In edit mode, Enter uses the selected tool on the cursor's cell. The pencil
  turns the cell on or off, the eraser clears it, the stamp places the selected
  pattern there, and the selection tool starts or ends a selection. Escape also
  ends a selection.
- In edit mode, Shift+F10 or the Menu key opens the insert pattern menu at the
  cursor.
- A polite live region announces the cursor's cell and whether it's live after
  each move or change.

The play page's other shortcuts, such as W, A, S and D to pan and Space to run,
still work while the board has focus. Clicking the board focuses it without
showing the cursor; the next arrow key or Enter starts from the cell under the
pointer.

## Motion on Home

Home's showcase runs a board behind its links and moves to the next pattern
every 30 seconds. Pause animation, beside Show next pattern, stops both, and
Play animation starts them again. When the system asks for reduced motion, they
start paused and the board shows each pattern's first generation. Turning
reduced motion on while the page is open pauses them too. Only Show next pattern
announces the new pattern's name; the 30-second rotation isn't announced.

## Menus from the keyboard

The user menu, Explore's sort menu, the Stamp pattern menu and the board's save
menu are `<details>` elements that use `useDetailsMenu`. Each closes when focus
moves outside it or a pointer is pressed outside it, so an open menu can't cover
the control that has focus. Escape closes the innermost open menu and returns
focus to its button. The keyboard test Tabs out of Explore's sort menu and finds
it closed, then checks Escape.

## Scrolling and zoom

The document scrolls, so on a phone or when zoomed in, the header and footer
scroll away with the page instead of covering it, and the mouse wheel, touch,
Page Down and the scroll bar reach the end of every page. Apart from the rule
below, don't give `html`, `body`, `#root`, `.app-layout` or `.app-main` a fixed
height or hidden vertical overflow, and don't fix a bar to the window.

A link or redirect to another page opens it at the top, because
`useScrollToTopOnNavigate` scrolls the document back up. Back and Forward
return to where the reader was, because the browser restores the document's
position itself.

From 768 px wide, the play page (`.App`) and the pages built on `.profile-layout`
(Explore, Profile, Settings, Account and My boards) fit the window instead. The
shell is then one window tall, `main` scrolls if a page doesn't fit, and panels
such as Explore's results scroll on their own; Page Down scrolls a panel once a
control inside it has focus. A rule in `App.css` picks these pages with
`:has()`, so a new page that needs a full-height layout should use one of these
classes. Below 768 px, which includes a 1280 px window at 200% or 400%, they
scroll with the document like every other page. Cards in `.profile-layout` keep
their full height, so a short window scrolls the page instead of cutting off a
card's text.

## Known gaps

None are known. File any barrier you find as an issue labeled `a11y`.
