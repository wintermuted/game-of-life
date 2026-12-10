# Deployment and badges

[Back to README](../README.md) | [Component library](component-library.md)

## GitHub Pages

GitHub Actions deploys the app and component catalog together:

- **Production:** Changes merged to `main` or `master` deploy the [live app](https://wintermuted.github.io/game-of-life/) and [component library](https://wintermuted.github.io/game-of-life/storybook/).
- **PR previews:** Each pull request receives a preview URL in a PR comment. The demo lives at `previews/pr-<number>/` and Storybook at `previews/pr-<number>/storybook/`. Previews are cleaned up when the PR closes.

The same build and deployment workflow stages both applications. App bundle and coverage
badges are generated before staging, so Storybook assets do not affect demo size
or production unit-coverage totals. Production replacement preserves other PR
previews; preview deployment and cleanup affect only that PR's directory.

Workflows live in `.github/workflows/`:

- `deploy-pages.yml` - Combined demo/catalog production and PR preview deployments.
- `cleanup-pr-preview.yml` - PR preview cleanup.

For hosted-development infrastructure rather than static Pages deployment, see
the [Terraform setup and operational guide](../infra/terraform/hosted-development/README.md).

## Bundle-size badges

Size badges regenerate on each production deployment. They total all built
JavaScript and CSS assets, including optional chunks, excluding source maps,
HTML, images, and other static files.

Gzip is calculated per file using Node's default compression settings; actual
server compression may differ. Sizes use decimal KB/MB. PR previews publish
their own badges without changing production totals.

## Unit-coverage badge

Coverage reports aggregate line coverage across the eight browser/game packages
from the production revision's unit tests, including untested source files.
Test files, setup, declarations, Storybook, and the independently tested identity
server are excluded.

CI combines workspace test configurations with V8 coverage and publishes the
badge alongside the app only after tests pass. Reproduce the report with:

```bash
npm run test:coverage
```

PR preview coverage badges remain isolated from the production badge.
