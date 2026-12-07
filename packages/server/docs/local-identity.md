# Local Game of Life identity BFF

The PostgreSQL-backed BFF now supports an **opt-in local React integration**.
The user menu links to `/account`; `/sign-out` uses the real provider flow.
Account feedback distinguishes loading, anonymous, authenticated and unavailable
sessions. The account page displays the BFF's opaque app-user identifier. The
header menu uses the signed-in username from the verified ID token when
available, or the translated Account label otherwise. No email, provider
profile, or business permission is exposed. The local profile is explicitly
separate from the signed-in account.

Anonymous play and synchronous `packages/api/src/browserStorage.ts` remain
unchanged. Explicit private **account boards** are now available through this
local BFF/PostgreSQL harness; there is no import, sync, social login or hosted
deployment. Pages, Storybook and production previews never enable identity:
the browser adapter requires both Vite development mode and
`VITE_LOCAL_IDENTITY=1`. Diagnostic forms remain server-only probes.

## Explicit account boards

Open `/play` through the printed BFF URL. The account-board section offers
**Save new account board**, **List account boards** and a confirmed **Load**.
Signing in never reads, imports or uploads browser boards automatically.
The existing browser Save, local library, drafts and storage-mode APIs remain
synchronous and independent. Static targets do not call board/session APIs.

The smallest saved snapshot is the current grid (including cell colors), full
game rules/custom life-like profile, rules-lock state and an explicitly entered
title. It is not a simulation history, local social/profile record, fork,
favorite, category/tag catalog entry or publication. No sample creator is
attached to account records. Records are private to the immutable BFF-local
account mapping; there is no public visibility switch.

After a successful save/load, **Save again (revision N)** updates that exact
account destination. A concurrent update returns **409 revision_conflict**;
neither the newer server original nor the editor is overwritten. List and
explicitly load the newer revision (replacing unsaved edits only after
confirmation), or explicitly save a new copy. Saving never resets edited
cells. Loading checks that the editor did not change during the request.
Successful load enters edit mode and clears local source IDs from the URL;
there is no automatic account-board loading on navigation/reload.

Account switches, session loss and authority/backend outages clear cached
lists/update destinations, **not** the in-memory edited cells/title or browser
originals. After reconnecting, explicitly reload to update an existing account
record, or explicitly save a new copy. A failed board request can clear those
destinations even when the same account's session is still valid.
Normal page navigation/reload still
has the existing editor's transient-state semantics; this slice does not add
automatic draft persistence/offline replay. An unconfirmed save response is
not success: list first before retrying a new save, since a committed request
may have lost its response. No mutation is automatically retried.

### Board API and migration

Migration **2**, `002-boards.sql`, adds owned JSONB snapshots, random UUID board
IDs, integer revisions and database timestamps. Apply it using the existing
migration service before starting the BFF; `/health` checks version 2. The
migration runner is transactional/advisory-locked and safely rerunnable.
Existing identity mappings/sessions and browser data are not migrated or
rewritten. Runtime cannot change owners, delete boards or modify schema.

`GET /api/boards` returns summaries `{ id, title, revision, updatedAt }`.
`GET /api/boards/:id` returns the complete snapshot plus those server fields.
`POST /api/boards` takes `{ snapshot: { title, grid, rules, rulesLocked } }`
and returns 201/revision 1. `PUT /api/boards/:id` takes
`{ snapshot, revision }` and returns 200 with the incremented revision.
All operations authorize with the current server session's immutable
`userId`, never a browser owner or provider token. Missing/other-owner records
both return 404. Every request introspects the opaque authority token.

Authenticated `/api/session` now returns the session-bound CSRF value and sets
its browser cookie. Board requests send it in `X-CSRF-Token`; mutations also
require exact Origin and JSON. An old session's CSRF is rejected after account
switching, including GETs, preventing old-account requests from being admitted
under a new cookie. The adapter checks authority before and after the request
and discards switched-account results. Existing login/logout form checks remain.
All responses are no-store. Inactive sessions return 401; mismatched
Origin/CSRF returns 403; malformed snapshots return 400; dependencies return
503 without silently admitting anonymous access.

The JSON request buffer has an **8 MB (8 MiB) safety boundary**, not a board/cell
quota. Measured current catalog snapshots peak at about 6.9 KB (309 cells);
a colored 100,000-cell snapshot with large coordinates measured about 2.5 MB.
Eight MiB permits several-fold headroom above that stress shape while bounding
buffering/JSON parsing within the existing 10-second request and bounded
PostgreSQL timeouts. There are no user-facing board-count quotas or separate
cell/title caps. Over-bound requests return 413 before persistence. Serialized
coordinate, color and complete rules shapes are validated without truncation.

`local.ps1 verify` includes focused real-PostgreSQL store/API/privilege tests,
actual React save/list/load, concurrent-device revision conflict, provider/BFF/
database restarts and outages, migration rerun, two separately registered real
accounts, shared-cookie switching and local source/draft preservation.
The pinned provider and task-owned cleanup contract below are unchanged.
The dense board verification phases are separated by a 61-second quiet window
to respect the real provider's 100-introspections-per-60-seconds policy.
Provider limits and authoritative admission remain unchanged; the verifier
does not retry mutations. Real throttling is an explicit unavailable response,
not anonymous access or a successful save; recheck after the authority recovers.

## Source and protocol contract

The harness downloads official `wintermuted/player-character` source at
[`943e5daf20aad1cacf736b3020bcde49e3cb7769`](https://github.com/wintermuted/player-character/commit/943e5daf20aad1cacf736b3020bcde49e3cb7769),
including merged [wintermuted/player-character#7](https://github.com/wintermuted/player-character/pull/7).
The source is task-local, ignored, and never added to this repository.
Its `docs/local-oidc.md`, `src/seed-clients.ts`, `src/local-tls.ts`,
`compose.yaml` and `compose.examples.yaml` are the authoritative local
enrollment/transport contracts. The earlier planning reference
`400e053ed1e0294ab259186bdac9ee7a3a52eebd` is not the runtime baseline.

Provider registration uses the documented local-only CLI in a **new** instance,
not public enrollment or account promotion. The provider remains Better
Auth/OAuth Provider 1.7.29. The BFF pins openid-client 6.9.1 and JOSE 6.2.18
and keeps its own runtime lockfile. No dependency or server export is added
to browser libraries.

Authorization code flow requests only `openid`, with S256 PKCE, state,
nonce and explicit JWKS non-repudiation checks. Confidential secrets, opaque
access tokens and transaction material remain server-side. ID tokens are
verified for identity and discarded, never used as business access tokens.
There is no refresh grant or `offline_access`.

## PowerShell commands from this repository's worktree root

Docker's Linux engine and terminal `wintermuted` GitHub credentials are required.
Each command is one line. Setup generates a GUID Compose project, four free loopback ports,
separate application database credentials and ignored state.

```powershell
& ".\packages\server\scripts\local.ps1" setup
```

```powershell
& ".\packages\server\scripts\local.ps1" start
```

```powershell
& ".\packages\server\scripts\local.ps1" stop
```

```powershell
& ".\packages\server\scripts\local.ps1" verify
```

Verification additionally requires installed workspace dependencies and
Playwright Chromium. If dependencies are missing:

```powershell
npm ci
```

If Playwright reports a missing executable:

```powershell
npx --no-install playwright install chromium
```

`start` prints exact A/B/inbox URLs and preserves state on repeat invocation.
Use `-StateDirectory "C:\absolute\ignored\directory"` consistently for another
independent instance. Never point it at an identity checkout or existing
preview. `stop` preserves volumes. `stop -RemoveOwnedState` removes only the
manifest's GUID project's volumes; it does not delete arbitrary directories.
`verify` defaults to a new task-owned state/project, uses separate headless
browser contexts, and tears down only that project's containers/volumes.
Sanitized evidence is written under its `evidence` directory.

### Actual application, not the diagnostic

Choose an unused dev port (32100 below is an example). In a dedicated terminal,
from this worktree root, run Vite directly; this is not a frontend build:

```powershell
$env:VITE_LOCAL_IDENTITY='1'; $env:VITE_BASE_URL='/'; npx --no-install vite --config packages/app/vite.config.mts packages/app --host 0.0.0.0 --port 32100 --strictPort
```

In another terminal, start only your isolated Compose project:

```powershell
& ".\packages\server\scripts\local.ps1" start -UiPort 32100
```

Open the printed **A or B URL**, not Vite's direct URL. The BFF serves the React
app through its development-only upstream proxy, so browser requests retain
the exact registered app Origin, host-only cookies and CSRF checks. The fixed
upstream is limited to `host.docker.internal`/loopback in the explicit test
harness; browser cookies and authorization are never forwarded to Vite.
Development CSP allows Vite's inline preamble/styles only on these UI responses.
HMR is disabled for this path; reload after edits. No global trust, DNS change
or public tunnel is required. Vite binds all interfaces for Docker access;
the allowed hosts are restricted, and it must not be exposed publicly.
Vite filesystem serving is strictly limited to the eight frontend packages
and workspace dependencies. Repository-root temporary state and server files
are outside the allowlist, including extensionless database password files.
Stop the dev terminal when finished. `start` without `-UiPort` restores the
diagnostic-only mode. `/diagnostic` remains available with the UI enabled.

Sign-in returns to `/` (the only permitted return path), where the user menu
reflects the session. The Account page offers sign-in, session recheck and
logout. State refreshes on startup, browser focus/visibility and manual recheck;
each mutation refreshes the authoritative session/CSRF immediately first.
Returning from Player Character through the browser's back/forward cache
clears the navigation latch and rechecks the authoritative session.
An outage displays unavailable, not a fabricated anonymous/authorized state.
No client-side permission gate or continuous background polling is claimed.

`GET /api/session` returns 200 with `{ authenticated: true, app, userId, csrf }`
and an optional `username`, or 401 with `{ authenticated: false, app, csrf }`.
The BFF records a nonblank string `preferred_username` only from the validated
ID token at sign-in, as display-only metadata inside the encrypted app session.
Existing sessions without it do not need a migration. Dependency outages return
503 without discarding valid durable sessions. All are no-store. `/protected`
retains the diagnostic contract. `POST /login` and `/logout` retain form bodies
and exact Origin/CSRF/return checks; `Accept: application/json` returns the
provider navigation URL rather than an automatic redirect, so the app can
show mutation failures before navigating. No secrets or identity/access tokens
are sent to the React app or written to browser storage.

Logout clears the app session **before** provider confirmation. The UI does not
claim cross-app completion from that alone. Only the validated one-use
`/logged-out` callback returns to the app; rejected callbacks remain explicit
errors. Afterward the account page reports only the authoritative absence of
an app session, not an inferred provider-wide logout result.
Verification rejects any existing state directory, even without `run.json`.
Provisioning is inside its cleanup scope: partial private source, archives,
keys and credentials are removed on failure, while `setup` retains persistent
state. Compose teardown runs only after runtime configuration is ready.

The server runs directly with `npm start` in `packages/server` when the
documented mounted configuration, database, identity transport and TLS files
are present. The Dockerfile performs dependency installation, not a frontend
or TypeScript build. Local lint/typecheck/build commands are intentionally
not required. Dedicated CI typechecks the server and exercises real PostgreSQL
tests without provisioning cloud resources.

### Browser E2E in CI

`.github/workflows/identity-e2e.yml` runs the same `local.ps1 verify` suite on
Ubuntu 24.04 for frontend/server changes in PRs to master and pushes to master, with
a manual dispatch option. It installs Chromium, provisions the pinned real
provider, inbox, separate PostgreSQL databases and both BFFs, then exercises
registration/verification, login/consent, SSO, restart persistence, callback
security, confirmed logout/device isolation, and React anonymous/account/outage
flows with local storage preservation, plus the explicit private-board matrix
described above. CI also checks the current static
account route makes no session requests; historical before screenshots remain
local PR evidence rather than a dependency on an old commit in CI.
Browser Back/BFCache recovery remains
covered by the component regression, not a real browser restoration assertion.

The pinned provider predates `preferred_username`, so the verifier expects the
Account fallback by default. For a disposable run paired with a provider source
that emits the claim, set `LIFE_EXPECT_PREFERRED_USERNAME=1` to require the
actual signed-in username in both the API response and the menu trigger.

The private provider requires the repository Actions secret
`PLAYER_CHARACTER_READ_TOKEN`: a dedicated wintermuted-owned fine-grained token
with **read-only Contents** access to `wintermuted/player-character`. The
workflow fails explicitly if it is missing; the default repository
`GITHUB_TOKEN` cannot read that other private repository. Do not reuse a broad
terminal credential. Fork PRs cannot receive the secret: run them from a trusted
maintainer branch after reviewing the code, never via `pull_request_target`.

CI uses `-Ci` only with disposable verification, applying
`compose.identity.ci.yaml` for Linux host-to-Vite access. Local Docker Desktop
resolution and persistent manual environments are unchanged. CI pre-creates
its provider bind mounts and runs certificate/client provisioning and both
BFFs as the runner's non-root UID/GID, preserving owner-only client-secret
and private-key permissions and cleanup without privileged deletion.
A 30-minute job
timeout bounds the run; normal success/failure cleanup removes its own private
source, keys, containers and volumes. Runner destruction also isolates timeout
or cancellation leftovers. Only the sanitized `evidence/` screenshots/results
are uploaded, retained for seven days; private state and logs are not artifacts.

## Durability, isolation and security limits

Each BFF has a separate PostgreSQL database/container, runtime password,
migration password, confidential client file and encryption secret. PostgreSQL
ports and back-channel TLS ports are unpublished. Runtime receives no migration
secret and cannot modify immutable user mappings or schema. Migration 1 is
explicit, transactional and advisory-locked; no request performs schema setup.
`app_users` is uniquely keyed by the exact `(issuer, subject)` pair. Email,
username and provider account presentation never determine ownership.

App sessions and flow cookie IDs are random and stored as SHA-256 lookups.
JOSE direct A256GCM compact JWE encrypts tokens/session state and transaction
material with a server-only key derived from the generated storage secret.
Keep the same key across restarts; changing it invalidates encrypted state.
No online key-rotation or backup/restore acceptance is claimed in this slice.

Browser-bound transactions are deleted atomically on consumption, expire
within ten minutes and have an atomic 1,000-active-transaction capacity
ceiling. Rejected/expired callbacks cannot resurrect them. Session lifetime
is at most one hour and no longer than the issued token lifetime.
Only `/` is an accepted return path; callbacks and postlogout destinations
are exact provider registrations. All responses are no-store. Form mutations
require an exact app Origin and browser-bound CSRF value; SameSite is not
the only guard. Login rotates the app session.

Protected probes introspect the opaque token and verify active status,
issuer, client, subject, sid, scope and expiry. Inactive authority revokes the
corresponding local session. Unavailable/inconsistent authority returns 503
without discarding a valid durable session. PostgreSQL connections are
limited to eight, with bounded connection/query/statement/idle timeouts.
Database TLS verification is mandatory outside the private local harness;
there is no insecure production fallback.

Back-channel validation requires JOSE signature, exact issuer/audience,
`logout+jwt`, event, nonempty sid/jti, bounded issue/expiry time and no nonce.
Replay insertion and sid revocation commit together. Duplicate valid delivery
is an acknowledged no-op. Durable sid tombstones stop a late callback from
recreating a revoked session. Tombstones/user mappings are deliberately
retained in this milestone; hosted retention needs a separately reviewed policy.
Admission, rotation and revocation serialize locally by provider-sid advisory
locks without granting runtime UPDATE privileges. Work admitted before provider logout may finish; no cross-service
atomicity claim is made.

RP logout first clears/revokes the local session, then invokes the real
provider confirmation/end-session flow without an ID token in a URL.
A returned state is one-use/browser-bound. Clearing a local cookie alone
does not claim cross-app logout completion. Provider callbacks affect only
the current sid; another device's provider session remains valid. Missed
callback delivery cannot preserve access because every protected probe
introspects authoritatively.

App A/B use distinct `.localhost` hosts, not merely distinct ports.
Their local HTTP cookies are host-only HttpOnly SameSite=Lax and intentionally
**non-Secure**. HTTPS configuration uses Secure `__Host-` cookies, but this
local exercise is not hosted HTTPS evidence.
The provider's safe harness uses container-only reserved `example.com`
aliases, seven-day generated CA/leaf certificates, unpublished callback
ports and identity-process-only CA trust. No global trust, host/DNS changes,
public tunnels, callback SSRF relaxation or TLS disabling is introduced.
Certificate expiry requires a fresh harness/project.

## Verification evidence

### Authenticated board storage, 2026-12-06

The board-storage working tree based on merged master
`be0d079bcccf1f608eb2c50fc458cb6b8f7a6275` passed the full real-provider/
PostgreSQL/BFF/React verifier in disposable project `life-identity-9bcb369f070e`.
It verified explicit save/list/load, colored cells/custom rules/lock restoration,
atomic stale-revision rejection, bidirectional two-account read/update denial,
actual edited-grid retention through account switches and authority/database
outages, restart retention, migration rerun, local originals/drafts, anonymous
play/static mode and provider-confirmed logout. Real PostgreSQL tests also
accepted the exact request boundary and returned 413 for over-bound chunked input.
All 38 focused editor/account tests and four existing browser-storage tests passed.
The dense verifier respected unchanged provider limits and waited for the new
authoritative session response before acting after shared-cookie switches.
Owned containers, volumes, private source, keys and credentials were removed;
sanitized before/after desktop/mobile screenshots and `results.json` remained in
`tmp/life-board-verify-final-20261206/evidence`. No hosted/offline/sync acceptance
or local lint/typecheck/build is claimed.

### React integration, 2026-12-06

The successor to merged [#124](https://github.com/wintermuted/game-of-life/pull/124)
was tested on master revision `95b9fb6c660511d2b171144676d4403947c852fc`.
Disposable project `life-identity-ccb834d697bf` used the same pinned provider
revision above. The full compatibility verifier passed, followed by actual
React navigation, anonymous playground, credential sign-in, truthful account
presentation, unchanged local/session storage, authority outage/recovery,
Origin/CSRF/return tampering rejection and provider-confirmed logout. The
other device remained authenticated. Desktop/mobile screenshots include the
actual parent placeholder sign-out page as the before reference.

Focused frontend tests passed (47 cases), alongside browser storage tests
(4 cases), local proxy guards and the parent PostgreSQL/protocol/cleanup tests.
No lint, typecheck or frontend build was run locally. Verification started
Vite programmatically, in task-owned browser contexts, and closed it afterward.
The harness removed only its owned containers, volumes and private material.
Sanitized `results.json` and screenshots are retained in this session's
`identity-ui-evidence` artifacts; the GUID project and exact runtime origins
are recorded in that JSON.

Completed on 2026-12-05 in disposable project
`life-identity-9bc49a6ddc73` against the pinned revision above:
identity `http://localhost:64381`, inbox `http://localhost:64382`,
A `http://app-a.localhost:64383`, B `http://app-b.localhost:64384`.
All thirteen recorded compatibility groups passed, including real provider
signatures delivered over the private TLS callbacks. Both devices were valid
before logout; only the initiating device lost access in both applications.
The deliberately stopped B retained its row with no callback replay record,
then lost that row/access on authoritative introspection after restart.
Authority outage returned 503 and recovery reused the surviving device session.

All four server tests passed against real PostgreSQL in that run. Separate
signed-library fixtures rejected ID-token issuer/audience/nonce/signature/expiry
and logout claim/signature violations; those are **not** live forged-provider
tests. Live negatives covered missing/tampered state, response issuer, nonce,
PKCE, repeated callbacks, real code reuse and missing/malformed TLS logout
requests. Existing browser-local storage (4 tests) and anonymous playground
save/fork/rules/playback (16 tests) passed via direct Vitest, without Nx builds.
No local lint/typecheck/application build was run; the new CI workflow has
had not been executed at the local evidence checkpoint. Publication starts CI;
its live results are reported on the pull request, not inferred from local tests.

Sanitized results and the token-free diagnostic screenshot were preserved at
`C:\Users\jnyeholt\.copilot\session-state\2682d8c5-8f44-4140-94df-bcf7a7d41d64\files\identity-bff-evidence`.
The disposable containers, volumes, networks and private source/key/credential
directories were removed; none of the pre-existing identity previews were changed.

See the task-local sanitized `evidence/results.json` for the completed run's
project, immutable provider revision, exact origins and concrete assertions.
The verifier distinguishes signed-library fixture negatives from actual
provider/browser tests; it does not substitute a fake provider for live gates.
It exercises signup, inbox verification, credential login/consent, two-client
SSO, two independent device contexts, immutable app mappings and isolated
cookies; callback negatives and code reuse; identity/BFF/PostgreSQL restarts;
signed current-session logout, deliberately missed callback, and authority
503/recovery.

Future slices require separate approval for explicit board CRUD/save/load,
selected import and hosted enrollment,
ingress, secret rotation, retention/restore, operational readiness and deployment.
Automatic synchronization, LWW, offline replay and first-login backfill in
the historical backend discovery plan are explicitly superseded.
