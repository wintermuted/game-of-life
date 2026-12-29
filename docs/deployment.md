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
| App or Storybook output                              | Page scans and their WCAG checks badge, then the site build, with full aggregate unit coverage, and its Cloudflare preview |
| Push to `master`                                     | Page scans, the site build and its Cloudflare deployment, even for documentation alone                                     |
| Local server/runtime                                 | Server/storage, hosted-image, database-isolation and identity E2E checks; no static site deployment                        |
| Cloudflare ingress or hosted Dockerfile              | Hosted contracts, Worker typecheck and image build                                                                         |
| Infrastructure                                       | Terraform validation/tests and database isolation                                                                          |
| Root dependencies or shared TypeScript configuration | All affected consumers                                                                                                     |
| Workflow or CI routing logic                         | Corresponding jobs; routing/coordinator changes exercise every route                                                       |
| Markdown-only documentation                          | Formatting and CI-script/guardrail tests, without builds, E2E or deployments, except that a push to `master` deploys       |

Formatting and CI-script tests always run, in the `tooling` job.
CodeQL runs for JavaScript/TypeScript/configuration changes and retains its weekly
full scan. Canonical-path checks run for package/layout changes. Deletions and both
sides of renames participate in detection. Missing Git history or Nx graph errors
fail detection rather than silently skipping checks.

Specialized workflows are reusable workflows called by the coordinator, not
independently triggered copies. The identity workflow retains manual dispatch;
manually dispatching `Validate Workspace` selects everything but deploys
nothing. To redeploy the site, re-run the latest `master` run of `Validate Workspace`.
Hosted resource deployment still requires its separate explicit manual inputs
and protected environment approvals. The reviewed infrastructure plan/apply
workflow remains manual-only; its changes activate credential-free Terraform
and saved-plan approval/recovery contract tests, never automatic provisioning.
No Nx Cloud account is required.

The always-present **CI** check aggregates selected job results and accepts
intentional skips. Use this check for branch protection rather than requiring
conditionally absent workflow checks. Aggregate coverage is generated once in
the site build, never from an affected-only subset; production and PR badges
remain isolated.

## Cloudflare Workers

A Cloudflare Worker serves the app and component catalog at
`https://game-of-life.jnyeholt.io/`
([#348](https://github.com/wintermuted/game-of-life/issues/348)), following corpo's
[hosting template and runbook](https://github.com/wintermuted/corpo/tree/main/hosting)
and its ADR 0007.

- **Production:** Every push to `master` builds the site for `https://game-of-life.jnyeholt.io/` after the page scans, in `Validate Workspace`'s `site` job, so the site always ships with the WCAG checks badge for its own build. The `cloudflare` job deploys it with Wrangler. It waits for any earlier deploy (`queue: max`) and skips itself when its commit is no longer `master`'s head or its run has a later attempt, so an older run never replaces a newer site. The `cloudflare-health` job, which has no token, then checks that the home page, `/play`, `/storybook/`, `storybook/index.json` and the badge each answer HTTP 200 without a redirect, with text only that file has, such as the home page's `og:url` or the badge's `"schemaVersion"`, since a missing file also gets the app with a 200. It tries each five times, including after a connection error, such as one before the custom domain's certificate is ready.
- **PR previews:** When `Validate Workspace` finishes on a pull request that changes the site, `cloudflare-preview.yml` publishes the site that run built to a Worker Preview at `pr-<number>-game-of-life.wintermuted.workers.dev`, and links it in one PR comment that later runs update. It publishes only while the PR is open and at the run's commit. `cloudflare-preview-cleanup.yml` deletes the preview when the PR closes. A PR's previews and its cleanup run in order in one queue, and none cancels another. Pull requests from forks and Dependabot get no preview. A preview is the build production would get, so its `og:url` names the production address.
- **The token:** Only `master` can read the `cloudflare` environment, which holds the `CLOUDFLARE_API_TOKEN` secret and the `CLOUDFLARE_ACCOUNT_ID` variable, and only the deploy, preview and cleanup jobs use it. They run only Wrangler, at the version the lockfile pins, with `master`'s `wrangler.jsonc`: no `npm ci`, no repository scripts and no pull request code. The preview and cleanup workflows run from `master`'s copy, after CI (`workflow_run`) and when a PR closes (`pull_request_target`), so a pull request's changes to them take effect only after it merges. `.github/scripts/cloudflare-workflows.spec.cjs` checks these rules.
- **Shared board links:** `/play` serves `play.html` with HTTP 200 and the page's link-preview tags, so board links such as `/play?pattern=…` load directly, and `/play.html` redirects to `/play` (`auto-trailing-slash`). Any other path without a file, such as `/explore`, gets the app with HTTP 200 (`single-page-application`), and the app's router shows that page or its not-found view.

The configuration:

- `wrangler.jsonc` configures the `game-of-life` Worker. It serves only static
  assets, from `_site/`, the folder where `site.yml` assembles the app,
  Storybook and badges; it has no `main` or `build`, so Wrangler runs no code from
  the repository.
- `packages/app/public/_headers` sets the security headers. Under `/storybook/`, it
  also lets wintermuted-ui's Storybook show this one in a frame and read its
  `index.json`.
- `packages/app/public/.assetsignore` leaves `404.html` out of the Worker, so its
  GitHub Pages redirect never runs there.
- Wrangler is a root dev dependency, so the lockfile pins the version deploys use.

To check the configuration locally, without a Cloudflare account, build the site
as CI does and serve it:

```bash
SITE_URL=https://game-of-life.jnyeholt.io/ npx nx run-many -t build --projects=@game-of-life/app,@game-of-life/storybook
node .github/scripts/stage-pages.cjs _site
npx wrangler dev
```

`wrangler dev` serves `_site/` at `http://localhost:8787` with the headers from
`_headers`.

`site.yml` stages both applications. App bundle and coverage badges are
generated before staging, so Storybook assets do not affect demo size or
production unit-coverage totals.

Workflows live in `.github/workflows/`:

- `run-tests.yml` - `Validate Workspace`: the page scans, then the site build and, from `master`, the Cloudflare deploy and its health check.
- `site.yml` - Builds the demo, Storybook and badges for one address and keeps them as the `site` artifact.
- `cloudflare-preview.yml` - PR previews on Cloudflare.
- `cloudflare-preview-cleanup.yml` - Deletes a PR's Cloudflare preview when it closes.
- `deploy-pages.yml` - Publishes the release that says the app has moved to the old GitHub Pages address, by hand only.
- `cleanup-pr-preview.yml` - Removes GitHub Pages previews made before the move.

For hosted-development infrastructure rather than the static site, see
the [Terraform setup and operational guide](../infra/terraform/hosted-development/README.md).

## GitHub Pages

GitHub Pages served the site before the move, and it keeps the last site
`master` deployed there. The repository's Pages source is still the `gh-pages`
branch, so GitHub's **pages build and deployment** run publishes each push to it,
but nothing pushes there automatically any more. For step 4 of corpo's runbook,
the old address gets one last release, with a notice on every page that the app
has moved. Publish it once, from `master`:

```bash
gh workflow run deploy-pages.yml --repo wintermuted/game-of-life --ref master
```

The notice links to `https://game-of-life.jnyeholt.io/`, asks readers to back up
their boards at the old address and restore them at the new one, and gives the
last day the old address serves the app: 90 days after the run. It's a link the
reader chooses, with no redirect, meta refresh or timer. Running the workflow
again moves the day.

- `deploy-pages.yml` runs only by hand (`workflow_dispatch`), and deploys only from `master`. Its `address` job reads the site's address from the repository's Pages settings (`html_url`, with `pages: read`), so no workflow names a `github.io` address. Its `site` job builds for that address with `site.yml`, with `MOVED_TO` and a `MOVED_UNTIL` 90 days on. That run has no page scans, so its `deploy` job waits for `Validate Workspace` on the same commit and puts that run's WCAG checks badge in place of the build's `failing · no scans ran`, keeping the build's own with a warning when there's none. It replaces everything on `gh-pages`, PR previews included, pushes to the branch without calling the Pages deployment API, and then waits for the old address to serve the release's `index.html`. It waits for any earlier deploy (`queue: max`), skips itself when its commit is no longer `master`'s head or its run has a later attempt, and retries on the latest `gh-pages` tip instead of force-pushing.
- Pull requests no longer get Pages previews. Until step 4, `cleanup-pr-preview.yml` still removes a closed PR's old preview from `previews/pr-<number>/`, and the preview of every other closed PR, and comments only when it removed one. It reads the other PRs' states on each push attempt, after fetching `gh-pages`, so a PR reopened meanwhile keeps its preview. `.github/scripts/pr-previews.cjs` decides which, and `pr-previews.spec.cjs` tests it.
- On Pages, `/play` is served from `play.html` with HTTP 200. Other deep links, such as `/explore`, load through `404.html`, which responds with HTTP 404 and then redirects into the app, keeping the build's base path. GitHub Pages serves `_headers` and `.assetsignore` as plain files; they hold nothing secret.

## Building for another host

The app names no host or domain in its code. Build settings, which only a
deploy sets, say where a build is published, and
`packages/app/src/hosting.ts` reads them:

| Setting         | Example                | Effect                                                                                                                                                                              |
| --------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_URL`      | `https://example.org/` | The address the site is published at, https only. It fills `og:url`, so link previews name the right address. Builds without it, such as local and test builds, leave `og:url` out. |
| `VITE_BASE_URL` | `/life/`               | The path the build is served under. Defaults to `SITE_URL`'s path, then `/`.                                                                                                        |
| `MOVED_TO`      | `https://example.net/` | Only for the old address's last build: the app's new address, https only. Every page shows a notice that the app has moved there. Needs `MOVED_UNTIL`.                              |
| `MOVED_UNTIL`   | `2027-03-28`           | The last day the old address serves the app, which the notice gives in the reader's language. Needs `MOVED_TO`.                                                                     |

A build without any setting works at a domain root, and a mistyped setting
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

## WCAG checks badge

The README's WCAG checks badge reads `badges/accessibility.json` from the live
site, a [Shields.io endpoint](https://shields.io/badges/endpoint-badge) file
that the page scans write, such as `passing · 201 tests`. The site deploys with
it even when the scans fail, so the badge then turns red, and it says
`failing · no scans ran` if they didn't run. A PR's Cloudflare preview has its
own copy, from that PR's scans, without changing production's. See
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
