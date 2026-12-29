# Deployment and badges

[Back to README](../README.md) | [Component library](component-library.md)

## Change-aware CI

`Validate Workspace` validates every pull request, whatever its base branch, so stacked
PRs get CI too, and pushes to `master`. A newer push to a pull request cancels its
older run; a push to `master` waits for the running one instead. A single detection job compares the PR merge base
with the checked-out merge commit, or the complete before/after range for a push.
It uses the Nx affected project graph, including transitive dependents, alongside
explicit paths for server, infrastructure, and workflow changes.
Markdown paths are excluded before Nx computes affected projects, including in
mixed documentation/code changes. Infrastructure validation declares its own
inputs, so browser-only lint and test configuration cannot activate Terraform
or database-isolation checks.

| Change                                               | Selected work                                                                                                              |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Browser/game package                                 | Affected package lint, typechecks, tests and builds; app dependents also activate hosted-image validation and identity E2E |
| App or Storybook                                     | Accessibility checks for each affected project (see [Accessibility](accessibility.md))                                     |
| App or Storybook output                              | Page scans and their WCAG checks badge, then Pages preview/production deployment, with full aggregate unit coverage        |
| Push to `master`                                     | Page scans and Pages production deployment, even for documentation alone                                                   |
| Local server/runtime                                 | Server/storage, hosted-image, database-isolation and identity E2E checks; no static Pages deployment                       |
| Cloudflare ingress or hosted Dockerfile              | Hosted contracts, Worker typecheck and image build                                                                         |
| Infrastructure                                       | Terraform validation/tests and database isolation                                                                          |
| Root dependencies or shared TypeScript configuration | All affected consumers                                                                                                     |
| Workflow or CI routing logic                         | Corresponding jobs; routing/coordinator changes exercise every route                                                       |
| Markdown-only documentation                          | Formatting and CI-script/guardrail tests, without builds, E2E or deployments, except that a push to `master` deploys Pages |

Formatting and CI-script tests always run, in the `tooling` job.
CodeQL runs for JavaScript/TypeScript/configuration changes and retains its weekly
full scan. Canonical-path checks run for package/layout changes. Deletions and both
sides of renames participate in detection. Missing Git history or Nx graph errors
fail detection rather than silently skipping checks.

Specialized workflows are reusable workflows called by the coordinator, not
independently triggered copies. The identity workflow retains manual dispatch;
manually dispatching `Validate Workspace` selects everything but deploys
nothing. To redeploy Pages, re-run the latest `master` run of `Validate Workspace`.
Hosted resource deployment still requires its separate explicit manual inputs
and protected environment approvals. The reviewed infrastructure plan/apply
workflow remains manual-only; its changes activate credential-free Terraform
and saved-plan approval/recovery contract tests, never automatic provisioning.
No Nx Cloud account is required.

The always-present **CI** check aggregates selected job results and accepts
intentional skips. Use this check for branch protection rather than requiring
conditionally absent workflow checks. Aggregate coverage is generated once in
the Pages workflow, never from an affected-only subset; production and PR badges
remain isolated.

## GitHub Pages

GitHub Actions deploys the app and component catalog together. The repository's
Pages source is the `gh-pages` branch, so GitHub's **pages build and deployment**
run is the one publisher: each push to `gh-pages` starts it, and it publishes the
branch. The deploy jobs only push to the branch and never call the Pages
deployment API, so a branch build in progress can't fail them.

- **Production:** Every push to `master` deploys the [live app](https://wintermuted.github.io/game-of-life/) and [component library](https://wintermuted.github.io/game-of-life/storybook/) after the page scans, in `Validate Workspace`, so the site always ships with the WCAG checks badge for its own build. The `deploy` job replaces the `gh-pages` root, keeping the previews, and the branch build publishes it. The job waits for any earlier deploy (`queue: max`) and skips itself when its commit is no longer `master`'s head or its run has a later attempt, so an older run never replaces a newer site.
- **PR previews:** Each pull request receives a preview URL in a PR comment. The demo lives at `previews/pr-<number>/` and Storybook at `previews/pr-<number>/storybook/`; the branch build publishes them like the root. Previews are cleaned up when the PR closes. Each PR deploys in its own concurrency group, so parallel PRs never cancel each other's deploy; pushes to `gh-pages` retry on the latest tip instead of force-pushing.
  - The cleanup shares that group. Before it pushes, the preview job checks that its PR is still open and still at the run's commit, and skips otherwise, so a run that finishes after the PR closes can't bring its preview back.
  - When a PR closes, `cleanup-pr-preview.yml` removes its preview and the preview of every other closed PR, so none stays on the site. It reads the other PRs' states on each push attempt, after fetching `gh-pages`, so a PR reopened meanwhile keeps its preview. `.github/scripts/pr-previews.cjs` decides both, and `pr-previews.spec.cjs` tests it.
- **Shared board links:** The app's build publishes the app page again as `play.html` and `play/index.html`, so GitHub Pages serves board links such as `/play?pattern=…` from `play.html` directly with HTTP 200 and the page's link-preview tags. A host that doesn't resolve extensionless URLs serves `play/index.html` instead, after redirecting `/play` to `/play/` if it needs to. Other deep links, such as `/explore`, still load through `404.html`, which responds with HTTP 404 and then redirects into the app. Pages answers every missing path with the site root's `404.html`, which keeps the build's base path and a `previews/pr-<number>/` prefix after it, so a preview's deep links open in that preview. A change to `404.html` therefore reaches previews only after it deploys to production.
- **Site address:** The `site` job reads the site's address from the repository's Pages settings (`html_url`, with `pages: read`) and builds with it as `SITE_URL`, so production is served under its path. A preview builds with the same `SITE_URL` and the base path `previews/pr-<number>/` under that path, and its comment and deployment status link to that address. Nothing in the workflows or the code names a `github.io` address, so a custom domain set in the Pages settings needs no code change. See [Building for another host](#building-for-another-host).

The same build and deployment workflow stages both applications in its `site`
job. App bundle and coverage badges are generated before staging, so Storybook
assets do not affect demo size or production unit-coverage totals. Production
replacement preserves other PR previews; preview deployment and cleanup affect
only that PR's directory.

Workflows live in `.github/workflows/`:

- `run-tests.yml` - `Validate Workspace`, which runs the page scans and then calls the Pages workflow.
- `deploy-pages.yml` - Combined demo/catalog production and PR preview deployments, called only from `Validate Workspace`.
- `cleanup-pr-preview.yml` - PR preview cleanup.

For hosted-development infrastructure rather than static Pages deployment, see
the [Terraform setup and operational guide](../infra/terraform/hosted-development/README.md).

## Building for another host

The app names no host or domain in its code. Two build settings, which only a
deploy sets, say where a build is published, and
`packages/app/src/hosting.ts` reads them:

| Setting         | Example                | Effect                                                                                                                                                                              |
| --------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_URL`      | `https://example.org/` | The address the site is published at, https only. It fills `og:url`, so link previews name the right address. Builds without it, such as local and test builds, leave `og:url` out. |
| `VITE_BASE_URL` | `/previews/pr-12/`     | The path the build is served under. Defaults to `SITE_URL`'s path, then `/`.                                                                                                        |

A build without either setting works at a domain root, and a mistyped setting
fails the build. Every build also:

- sets `404.html` to keep the base path's segments when it redirects a deep
  link into the app;
- publishes `play.html` and `play/index.html`, so `/play` loads with HTTP 200
  whether or not the host resolves extensionless URLs.

For example, this builds the app for `https://example.org/life/` into
`packages/app/build`:

```bash
SITE_URL=https://example.org/life/ npm run build:app
```

The settings are inputs of the app's Nx `build` target, so a cached build is
never reused for another address. CI checks the build both ways: the page scans
serve the default build at the root, and the Playwright checks serve one under
a path.

## Cloudflare Workers

game-of-life is moving to a Cloudflare Worker at `https://game-of-life.jnyeholt.io/`
([#348](https://github.com/wintermuted/game-of-life/issues/348)), following corpo's
[hosting template and runbook](https://github.com/wintermuted/corpo/tree/main/hosting)
and its ADR 0007. The configuration is in place, but nothing deploys to Cloudflare
yet, so GitHub Pages still serves the live site.

- `wrangler.jsonc` configures the `game-of-life` Worker. It serves only static
  assets, from `_site/`, the folder where the `site` job assembles the app,
  Storybook and badges; it has no `main` or `build`, so Wrangler runs no code from
  the repository. Unknown paths get the app with HTTP 200
  (`single-page-application`), `/play` serves `play.html`, and `/play.html`
  redirects to `/play` (`auto-trailing-slash`).
- `packages/app/public/_headers` sets the security headers. Under `/storybook/`, it
  also lets wintermuted-ui's Storybook show this one in a frame and read its
  `index.json`.
- `packages/app/public/.assetsignore` leaves `404.html` out of the Worker, so its
  GitHub Pages redirect never runs there.
- Wrangler is a root dev dependency, so the lockfile pins the version deploys use.

GitHub Pages serves `_headers` and `.assetsignore` as plain files; they hold nothing
secret. To check the configuration locally, without a Cloudflare account, build
the site as CI does and serve it:

```bash
SITE_URL=https://game-of-life.jnyeholt.io/ npx nx run-many -t build --projects=@game-of-life/app,@game-of-life/storybook
node .github/scripts/stage-pages.cjs _site
npx wrangler dev
```

`wrangler dev` serves `_site/` at `http://localhost:8787` with the headers from
`_headers`.

## WCAG checks badge

The README's WCAG checks badge reads `badges/accessibility.json` from the live
site, a [Shields.io endpoint](https://shields.io/badges/endpoint-badge) file
that the page scans write, such as `passing · 201 tests`. The site deploys with
it even when the scans fail, so the badge then turns red, and it says
`failing · no scans ran` if they didn't run. PR previews publish their own copy
under `previews/pr-<number>/badges/` without changing production's. See
[Accessibility](accessibility.md#the-checks-badge).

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
