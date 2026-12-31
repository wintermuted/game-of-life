# Accessibility statement for Game of Life

[![WCAG 2.2 AA checks](https://img.shields.io/endpoint?url=https%3A%2F%2Fgame-of-life.jnyeholt.io%2Fbadges%2Faccessibility.json)](https://github.com/wintermuted/game-of-life/actions/workflows/run-tests.yml?query=branch%3Amaster)
[![Manual accessibility check: not yet](https://img.shields.io/badge/manual_check-not_yet-6e7781)](#manual-checks)

Game of Life should be usable by everyone, including people who use a keyboard, a screen reader, zoom or reduced motion. This statement says what we check, what we know doesn't work yet and how to tell us about a barrier.

Last updated: December 26, 2026.

## Target

Game of Life aims to meet the [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/) at Level AA, following the wintermuted accessibility standard. That means every Level A and Level AA success criterion, on every page and in every state you can reach, in the light and dark themes.

## Conformance status

Game of Life hasn't been evaluated against every WCAG 2.2 Level A and AA success criterion, so we don't claim that it conforms. Its checks are below. Passing them doesn't mean it conforms.

## Automated checks

These checks run on every pull request and every push to `master` that changes the code they check, and the page scans run on every push to `master`. Any violation fails the run. The checks badge at the top shows whether the page scans passed on `master`, for the build the site at `https://game-of-life.jnyeholt.io/` shows, and [the latest results](https://github.com/wintermuted/game-of-life/actions/workflows/run-tests.yml?query=branch%3Amaster) list each check.

| Check       | What it covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static lint | The standard's 27 jsx-a11y rules, on every `.tsx` file.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Components  | Every Storybook story, checked with axe's default rules, which include WCAG 2.2 Level AA, in the light theme, with some stories again in the dark theme and in Spanish.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Pages       | Every page reachable without signing in, 12 in all including the not-found view, and the keyboard shortcuts dialog over Play and About and Explore's table view, checked with axe against WCAG 2.2 Level AA in the light and dark themes at 1280 by 720 CSS pixels, and 11 menus, dialogs and other states on those pages, at 1280 by 720 and on a 412 by 915 phone. The same 211 tests check page titles; the play board, its menus and the shortcuts dialog from the keyboard; the board's tooltips and controls from 320 to 1280 CSS pixels wide, in English and Spanish; scrolling at 320 by 256 and on a phone; the contrast of the text over Home's showcase board; and the contrast of text field and select borders. [What the checks cover](#what-the-checks-cover) has the details. |

Automated checks find only some barriers. They don't check:

- what a screen reader announces, including live updates such as the generation count;
- focus visibility and a logical focus order, only that the play page's controls can be reached and used;
- 200% zoom, reflow at 320 CSS pixels wide, text spacing and orientation, except where [What the checks cover](#what-the-checks-cover) says so;
- motion, because the page scans emulate reduced motion;
- whether names, labels and text alternatives make sense, only that they exist;
- colors drawn on a canvas, such as cells, grid lines and palettes, apart from the text over Home's showcase board, because axe can't read canvas pixels;
- states the checks don't reach, such as pages that need a signed-in account or the identity server, and hover and drag interactions the tests don't perform;
- the Spanish translations, except in the stories and board tests that use them.

## Manual checks

In December 2026, a session went through the manual checklist on every page and state it could reach, 37 in all, in the light and dark themes, in Chromium, at desktop width, at 200% and 400% zoom and with a phone emulated. It's recorded in [wintermuted/corpo#264](https://github.com/wintermuted/corpo/issues/264#issuecomment-8041293335), in a private repository, and the 14 issues it opened here, [#263](https://github.com/wintermuted/game-of-life/issues/263) to [#274](https://github.com/wintermuted/game-of-life/issues/274), [#276](https://github.com/wintermuted/game-of-life/issues/276) and [#277](https://github.com/wintermuted/game-of-life/issues/277), are fixed. It reviewed the browser's accessibility tree instead of using a screen reader, so it isn't a whole pass yet: someone still needs to try the main tasks with NVDA and VoiceOver and on a real phone.

## Known limitations

None known.

## Tested with

- **Browsers:** Chromium, in the automated checks and the session pass.
- **Themes and modes:** light and dark, in English, with some stories and board tests in Spanish.
- **Viewports:** 1280 by 720 CSS pixels, a 412 by 915 phone and widths down to 320 CSS pixels in the automated checks; 1280 by 900, 640 by 450, 320 by 256 and an emulated Pixel 7 in the session pass.
- **Assistive technology:** none yet; the manual checks will use NVDA with Firefox and VoiceOver with Safari.

Game of Life relies on HTML, CSS, JavaScript and WAI-ARIA, and the canvas element, to work with your browser and assistive technology.

## Report a barrier

If something in Game of Life stops you from using it, please tell us:

- [Open an issue](https://github.com/wintermuted/game-of-life/issues/new?labels=a11y&title=Accessibility%20barrier%3A%20). Say what you were trying to do, on which page, and which browser and assistive technology you use.

We'll add it to Known limitations and track the fix there.

## For contributors

### What the checks cover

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
| Fields    | The borders of the text fields and selects in Explore's filters, the editor's Active ruleset, the Custom Pattern coordinates, the stamp menu's search, the draw color picker's hex field and the save board and pattern info dialogs reach 3:1 against both the surface behind them and their own fill, in light and dark themes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `@game-of-life/app:a11y`; the same CI job.                        |
| Header    | On a 360 × 740 and a 320 × 640 phone, in English and Spanish, the play page's board header shows the whole board title, for a new board in edit mode and for a pattern in play mode.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `@game-of-life/app:a11y`; the same CI job.                        |

The page checks cover these views:

- **Game of Life:** landing, pattern selection, the play board in play and edit
  modes, the keyboard shortcuts dialog, the app switcher drawer with its built-in list,
  Explore in card and table views, About,
  Profile, Settings with a backup to restore and a refused backup file, and the signed-out
  account, My boards and sign-out pages, and the not-found view for a path with no page.
  The static build has no sign-in, so account pages show their signed-out state.

The page checks run against the app's production build, served by Vite preview.
They emulate reduced motion and set each theme before the page loads.

### CI

The **Accessibility** job in `Validate Workspace` runs the page scans whenever
CI builds the site: on every push to `master`, and on pull requests that change
the app, the component library, a package either imports, or the site workflow
and its scripts. It runs the Storybook check too when change detection
marks the component library as affected. It runs in the lockfile's
`mcr.microsoft.com/playwright` image, which already has Chromium and its system
libraries. The **CI** check requires it to pass. Lint runs for every affected
package in the existing lint job.

A Playwright update in `package-lock.json` must also update the image tag in
`.github/workflows/run-tests.yml` and `.github/workflows/identity-e2e.yml`;
`.github/scripts/playwright-image.spec.cjs` fails until they match, and each job
checks that its image has the lockfile's Chromium before using it.

### The checks badge

The Accessibility job runs the page scans in a step of their own, with
`.github/scripts/a11y-report.cjs` as a second `node:test` reporter, which
writes each test's result to `packages/app/a11y-report.json`.
`.github/scripts/a11y-badge.cjs` turns that into a
[Shields.io endpoint](https://shields.io/badges/endpoint-badge) file with the
messages and colors the standard gives, such as `passing · 201 tests` or
`failing · 2 of 201 tests`, and fails its step when the badge does. The
`site` job runs after the scans, even when they fail, and puts the file at
`badges/accessibility.json` in the built site, on pull requests too, where the
Cloudflare preview shows it. It writes `failing · no scans ran` if the scans
didn't run. Only a push to `master` deploys it, in the `cloudflare` job, which
skips itself when its commit is no longer `master`'s head or its run has a later
attempt. See [Deployment](deployment.md#cloudflare-workers). `.github/scripts/a11y-badge.spec.cjs`
tests both scripts.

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

### Run the checks locally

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

### Adding pages and components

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

### The board from the keyboard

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

### Motion on Home

Home's showcase runs a board behind its links and moves to the next pattern
every 30 seconds. Pause animation, beside Show next pattern, stops both, and
Play animation starts them again. When the system asks for reduced motion, they
start paused and the board shows each pattern's first generation. Turning
reduced motion on while the page is open pauses them too. Only Show next pattern
announces the new pattern's name; the 30-second rotation isn't announced.

### Menus from the keyboard

The user menu, Explore's sort menu, the Stamp pattern menu and the board's save
menu are `<details>` elements that use `useDetailsMenu`. Each closes when focus
moves outside it or a pointer is pressed outside it, so an open menu can't cover
the control that has focus. Escape closes the innermost open menu and returns
focus to its button. The keyboard test Tabs out of Explore's sort menu and finds
it closed, then checks Escape.

### Scrolling and zoom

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

### Keeping this statement current

Update this statement and its `Last updated` date in the pull request that
changes what a check covers, fixes a known limitation or records a manual
check, and add a newly filed barrier issue to Known limitations, as the
standard's "Keeping the statement current" section says. Only barrier issues
go there: other `a11y` issues, such as badge, statement and coverage Tasks,
don't, and gaps in what the checks cover go in the "They don't check" list.
