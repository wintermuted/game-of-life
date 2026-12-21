<img src="packages/app/public/gol-mark.svg" alt="Game of Life app icon: a green R-pentomino" width="80" height="80" />

# Game of Life

[![Unit Tests](https://github.com/wintermuted/game-of-life/actions/workflows/run-tests.yml/badge.svg)](https://github.com/wintermuted/game-of-life/actions/workflows/run-tests.yml)
[![Unit test line coverage](https://wintermuted.github.io/game-of-life/badges/unit-test-coverage.svg)](https://github.com/wintermuted/game-of-life/actions/workflows/run-tests.yml)
[![JS + CSS (gzip)](https://wintermuted.github.io/game-of-life/badges/bundle-gzip.svg)](https://wintermuted.github.io/game-of-life/)
[![JS + CSS (uncompressed)](https://wintermuted.github.io/game-of-life/badges/bundle-uncompressed.svg)](https://wintermuted.github.io/game-of-life/)

An interactive [Conway's Game of Life](https://en.wikipedia.org/wiki/Conway%27s_Game_of_Life)
app built with TypeScript and React. Explore patterns, draw cells, adjust rules,
and save boards in your browser.

**[Play the app](https://wintermuted.github.io/game-of-life/)** |
**[Browse the component library](https://wintermuted.github.io/game-of-life/storybook/)**

## Get started

Use Node.js 24 LTS (24.15.0 or newer), or Node 22.22.2 or newer.
The root `.nvmrc` selects Node 24.

```bash
npm ci
npm run dev
```

The app lives in `packages/app`; run commands from the repository root.
Use `npm test` for workspace tests and `npm run storybook` for the component catalog.
Local identity and private account boards are opt-in; anonymous play and browser-local
boards do not require a server.

## Documentation

- [Architecture](docs/architecture.md) - Package responsibilities, dependency boundaries, and project background.
- [Development](docs/development.md) - Commands, tooling, code organization, and contributor guidelines.
- [Component library](docs/component-library.md) - Storybook examples, authoring, and extracted components.
- [Accessibility](docs/accessibility.md) - WCAG 2.2 AA target, automated checks, running them locally, and known gaps.
- [Deployment and badges](docs/deployment.md) - Change-aware CI, GitHub Pages, PR previews, coverage, and bundle-size reporting.
- [Local identity](packages/server/docs/local-identity.md) - Optional identity server and private account-board setup.
- [Pixel Art Builder](packages/pixel-art-app/README.md) - Standalone transparent pixel-art editor (`npm run dev:pixel-art`), not deployed with the game.
- [Hosted development rollout](docs/plans/hosted-development-rollout.md) - End-to-end CI gates, missing automation and acceptance.
- [Architecture decisions](docs/adr/README.md) - Hosted resource boundaries, lifecycle approvals and credential custody.
- [Hosted infrastructure](infra/terraform/hosted-development/README.md) - Infrastructure setup and operational guidance.

## Technology

TypeScript 6, React 19, React Router 7, Vite 8, Nx npm workspaces,
Vitest 5, and [Wintermuted UI](https://github.com/wintermuted/wintermuted-ui).
Oxlint and Oxfmt provide linting and formatting.

**Known limitation:** UI performance can degrade with large grids.
