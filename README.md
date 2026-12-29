<img src="packages/app/public/gol-mark.svg" alt="Game of Life app icon: a green R-pentomino" width="80" height="80" />

# Game of Life

[![Unit Tests](https://github.com/wintermuted/game-of-life/actions/workflows/run-tests.yml/badge.svg)](https://github.com/wintermuted/game-of-life/actions/workflows/run-tests.yml)
[![Unit test line coverage](https://wintermuted.github.io/game-of-life/badges/unit-test-coverage.svg)](https://github.com/wintermuted/game-of-life/actions/workflows/run-tests.yml)
[![JS + CSS (gzip)](https://wintermuted.github.io/game-of-life/badges/bundle-gzip.svg)](https://wintermuted.github.io/game-of-life/)
[![JS + CSS (uncompressed)](https://wintermuted.github.io/game-of-life/badges/bundle-uncompressed.svg)](https://wintermuted.github.io/game-of-life/)
[![WCAG 2.2 AA checks](https://img.shields.io/endpoint?url=https%3A%2F%2Fwintermuted.github.io%2Fgame-of-life%2Fbadges%2Faccessibility.json)](docs/accessibility.md)
[![Manual accessibility check: not yet](https://img.shields.io/badge/manual_check-not_yet-6e7781)](docs/accessibility.md#manual-checks)

An interactive [Conway's Game of Life](https://en.wikipedia.org/wiki/Conway%27s_Game_of_Life)
app built with TypeScript and React. Explore patterns, draw cells, adjust rules,
and save boards in your browser.

**[Play the app](https://wintermuted.github.io/game-of-life/)** |
**[Browse the component library](https://wintermuted.github.io/game-of-life/storybook/)**

## Get started

Use Node.js 26 LTS; the root `.nvmrc` selects it.

```bash
npm ci
npm run dev
```

The app lives in `packages/app`; run commands from the repository root.
Use `npm test` for workspace tests and `npm run storybook` for the component catalog.
Local identity and private account boards are opt-in; anonymous play and browser-local
boards do not require a server.

## Back up and restore

The app keeps your boards and settings in your browser, so they stay on one device and one
site. To move them, open **Settings** and choose **Back up all data**. That downloads
`game-of-life-backup-YYYY-MM-DD.json` with your saved, recent and favorite boards, board names,
fork history, profile, storage mode, theme and language, from whichever storage mode is active.
Nothing is uploaded, and the file holds no passwords or tokens.

To restore, choose **Restore from backup** in Settings and pick the file. The app shows the
backup's date and what it holds, and changes nothing until you choose **Replace my data**, which
replaces everything the app keeps in that browser. A file from another app, a newer backup
format or a damaged file is refused, and your data stays as it was.

The file uses the backup format shared by every Wintermuted app:
`{ "app": "game-of-life", "schemaVersion": 1, "exportedAt": "<ISO 8601>", "data": { ... } }`,
where `data` holds each value under the browser storage key it's kept under.

## Documentation

- [Architecture](docs/architecture.md) - Package responsibilities, dependency boundaries, and project background.
- [Development](docs/development.md) - Commands, tooling, code organization, and contributor guidelines.
- [Component library](docs/component-library.md) - Storybook examples, authoring, and extracted components.
- [Accessibility](docs/accessibility.md) - Accessibility statement: WCAG 2.2 AA target, automated and manual checks, known limitations, and how to report a barrier.
- [Deployment and badges](docs/deployment.md) - Change-aware CI, Cloudflare and GitHub Pages deployment, PR previews, coverage, and bundle-size reporting.
- [Local identity](packages/server/docs/local-identity.md) - Optional identity server and private account-board setup.
- [Pixel Art Builder](https://github.com/wintermuted/pixel-art-builder) - The standalone pixel-art editor now lives in its own repository.
- [Hosted development rollout](docs/plans/hosted-development-rollout.md) - End-to-end CI gates, missing automation and acceptance.
- [Architecture decisions](docs/adr/README.md) - Hosted resource boundaries, lifecycle approvals and credential custody.
- [Hosted infrastructure](infra/terraform/hosted-development/README.md) - Infrastructure setup and operational guidance.

## Accessibility

Game of Life aims to meet WCAG 2.2 Level AA. The [accessibility statement](docs/accessibility.md)
says what's checked, what doesn't work yet and how to report a barrier.

## Technology

TypeScript 6, React 19, React Router 7, Vite 8, Nx npm workspaces,
Vitest 5, and [Wintermuted UI](https://github.com/wintermuted/wintermuted-ui).
Oxlint, Stylelint, and Oxfmt provide linting and formatting.

**Known limitation:** UI performance can degrade with large grids.
