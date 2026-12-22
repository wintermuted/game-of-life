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
local BFF/PostgreSQL harness, including explicit selected browser-board copies
and confirmed account-board deletion; there is no sync or social login. This
local harness is not a hosted deployment. Pages, Storybook and ordinary
production previews never enable identity:
the browser adapter requires both Vite development mode and
`VITE_LOCAL_IDENTITY=1`. Diagnostic forms remain server-only probes.
The separate [hosted-development runtime](hosted-development.md) uses its own
explicit production target; it never enables the local transport flags.

Operator-enrolled shared-account deletion adds a separate provider review
handoff and narrow authenticated cleanup endpoint. See
[the cleanup contract and 30-day retention policy](shared-account-cleanup.md).
The immutable provider pin below includes the paired feature.
`verify -SharedDeletion` enrolls both disposable instances and extends the
original full compatibility suite with deletion/retry/preservation coverage.

## Idle-session integration

The harness pins immutable provider main commit
`127334fb9ab51b0419814d023583cfe99607ab5f`, which merged
[wintermuted/player-character#25](https://github.com/wintermuted/player-character/pull/25).
It includes usernames, the provider's 15-minute idle policy and the
confidential-client activity bridge plus coordinated account deletion. Ordinary local/CI verification uses this
published source without a provider patch. The bridge uses a dedicated
metadata-only endpoint, not an OAuth token response. Missing or unsupported
discovery still returns a truthful 503, not an anonymous session or an activity
success. No moving branch is substituted for the immutable pin.

For disposable local verification only, `local.ps1 verify -ProviderPatch`
accepts an explicitly supplied patch against the pinned source. It applies
only inside the new run's private downloaded provider directory, never an
external checkout. It is rejected for persistent instances and CI. The run's
evidence records that a patch was supplied; the pin alone is not its provenance.
The downloaded copy gets its own private Git metadata and a reverse-application
check, preventing Git from silently skipping hunks against this enclosing
consumer worktree. That metadata is removed with the owned provider copy.

Use `verify -LifecycleOnly -ProviderPatch` for the focused real-browser session
suite (actual signup/inbox verification, username, visible activity, warning,
continuation, token races, expiry and cross-app logout). It uses the same
isolated databases, policy and cleanup as full verification, but does not claim
the legacy restart/board suite passed. Both browsers navigate to blank pages
during the 61-second quota boundary so background polls cannot keep the native
rate-limit window hot.

Disposable verification adds `compose.identity.verify.yaml`, running the same
declared `tsx` identity entry point directly with `--web-dev`. The pinned Nx
development wrapper was observed waiting for another `identity:dev` process
after a container restart even on the unpatched baseline. This verifier-only
override avoids stale development-task locks without changing provider source,
session policy, persistent `start`, or the full restart/persistence gates.
Failures retain sanitized startup/container-health evidence in
`evidence/runtime-failure.json` before task-owned resources are removed.

The BFF discovers `player_character_session_activity_endpoint` and requires
its exact value to be the trusted issuer's `/oauth2/session-activity` endpoint
before sending confidential-client credentials. Missing or untrusted discovery
fails closed; no token-endpoint fallback or cross-origin credential forwarding
is allowed. It sends a form to `/api/auth/oauth2/session-activity`
with `grant_type=urn:wintermuted:params:oauth:grant-type:session-activity`,
`client_id`, `client_secret`, `subject_token` and `intent=read|activity|continue`.
The harness explicitly enables `LOCAL_SESSION_RENEWAL=1` for the provider and
its seed step. Only local clients enrolled for the renewal extension grant may
use activity; the activity URI is not advertised in `grant_types_supported`.
The metadata-only response is not cast or padded into an OAuth token response.
No browser cookie, Origin, scope, user ID, sid or extra parameter is forwarded
to the provider. The provider binds the existing opaque token to its live
session/client/user and returns `{ expires_at, server_now, warning,
token_expires_at }` in Unix seconds. Browser JSON exposes only
`idle: { expiresAt, serverNow, warning }`, with times in milliseconds.

`GET /api/session/lifecycle` adds the idle state to an authoritative session
check. Existing `GET /api/session` remains introspection-only for board and
login/logout preflights, so rapid board operations do not consume activity
requests. No authorization result is cached.
The dedicated activity endpoint and token endpoint each retain their native
20-requests-per-60-seconds quota; introspection remains 100 per 60 seconds.
Visible pages read lifecycle state every 30 seconds; focus/visibility restoration
also rechecks. Reads and simulation frames/timers never extend idle expiry.
Trusted pointer, key and wheel input in a visible, focused page reports activity
at most once per 30 seconds. Hidden tabs and synthetic input do not report
activity. Input overlapping a read waits for that request, then rechecks
visibility, focus, current session and the warning deadline before posting;
a read cannot satisfy an activity request. In the final minute ordinary activity stops extending the session;
a translated inline warning offers **Stay signed in**, which explicitly
continues a still-live session. Neither intent can revive expiry or logout.
Warning/expiry timing uses the server's remaining lifetime, not agreement
between browser and provider wall clocks.

`POST /api/session/activity` accepts only form fields `csrf` and
`intent=activity|continue`, requiring exact app Origin, the browser CSRF cookie
and the current locked session's CSRF. An inactive session returns 401; denied
Origin/CSRF returns 403; malformed input returns 400; outages or inconsistent
provider claims return 503. Polling observes cross-app logout without navigation.
Expiry/outage disconnect account destinations but do not reset edited cells,
titles, local boards or browser drafts, or stop anonymous play.

Opaque-token renewal remains a **separate, non-activity** operation. Protected
admission rotates near expiry through the existing `session-renewal` grant.
It validates the original binding, validates/introspects the replacement before
authorization, and persists the new encrypted token/expiry under the same sid
advisory lock as logout. Each waiter reloads the durable token after acquiring
that lock. Atomic delete/insert preserves the runtime's existing no-UPDATE
privileges. Authenticated session responses renew the app cookie to 15 minutes
independently of the original token deadline. No token reaches browser storage.

## Explicit account boards

Open `/play` through the printed BFF URL. The account-board section offers
**Save new account board**, **List account boards** and a confirmed **Load**.
Each listed board also offers **Delete**, followed by explicit confirmation
of its title, revision and destination account. Deletion erases the saved
snapshot, never the editor or browser original, and detaches an edited board's
update destination. A stale revision cannot delete a newer save. An unconfirmed
deletion can safely be retried against the same listed revision.
Signing in never reads, imports or uploads browser boards automatically.

**My boards** (`/account/boards`, in the account menu and linked from Account
and Profile) is the management page for the same records. It lists the
signed-in account's boards when opened, with **Refresh list**, the same
confirmed **Delete** and **Choose browser boards** copy flow. **Open in Play**
hands the board ID to the editor through in-memory navigation state, never the
URL; the editor consumes it once and performs the same checked load, so reload
and back navigation do not load it again. Signed-out visitors see the session
state and **Sign in with Player Character**; no board request is made.
The existing browser Save, local library, drafts and storage-mode APIs remain
synchronous and independent. Static targets do not call board/session APIs.

**Choose browser boards** reads only the current browser storage mode after
the user requests it. Select individual sources, review the destination's
opaque signed-in account identifier, then confirm the copy. Source snapshots
are captured at selection-list time; later local edits are not silently uploaded.
Only title, decoded colored grid, rules (legacy missing rules use the existing
standard defaults) and lock state are copied. Browser records, favorites,
metadata and drafts remain intact, and the mounted editor is never replaced.
Results appear per source, including invalid data, completed copies and
unconfirmed requests. Retry explicitly reuses unfinished snapshots; successful
items are skipped. A session/outage failure stops the remaining batch, retaining
partial results. Temporary unknown authority aborts in-flight requests but keeps
the captured sources, prepared snapshots and outcomes under the last confirmed
session. No requests resume until that exact owner/CSRF is revalidated and the
user confirms a retry. Confirmed sign-out, account changes and replacement
sessions clear the batch and confirmation; sources must be selected again.

Copies are content-addressed by SHA-256 over the browser source identifier and
canonical snapshot. The database uniquely binds this import receipt to the
server-owned account. Concurrent/reloaded retries return the existing account
copy without updating it, even if a newer revision was saved remotely.
A deleted copy returns 410 rather than being resurrected. Change and explicitly
save the browser source before copying a new snapshot, or use ordinary explicit
save-as-new from the editor. There is no background replay or automatic upload.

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
migration service before starting the BFF. Migration **3**,
`003-board-management.sql`, adds account-scoped import receipts and deletion
timestamps; `/health` requires version 3. Deletion clears the JSONB snapshot
and keeps only a content-free ownership/revision/import receipt, so retries
remain safe and cannot recreate deleted content. The
migration runner is transactional/advisory-locked and safely rerunnable.
Existing identity mappings/sessions and browser data are not migrated or
rewritten. Runtime cannot change owners/import receipts, physically delete rows
or modify schema; its column-limited UPDATE grant additionally permits setting
the deletion timestamp while erasing the snapshot.

`GET /api/boards` returns summaries `{ id, title, revision, updatedAt }`.
`GET /api/boards/:id` returns the complete snapshot plus those server fields.
`POST /api/boards` takes `{ snapshot: { title, grid, rules, rulesLocked } }`
and returns 201/revision 1. `PUT /api/boards/:id` takes
`{ snapshot, revision }` and returns 200 with the incremented revision.
`DELETE /api/boards/:id` takes `{ revision }` and returns
`{ deleted: true }` (200, including retries of that exact deleted revision).
`POST /api/boards/import` takes `{ snapshot, importKey }`, where `importKey`
is a 64-character lowercase hex digest, and returns the existing or created
record (200). Reusing a receipt with different content returns
409 `import_conflict`; a deleted import returns 410 `import_deleted`.
All operations authorize with the current server session's immutable
`userId`, never a browser owner or provider token. Missing/other-owner records
both return 404. Every request introspects the opaque authority token.

Authenticated `/api/session` now returns the session-bound CSRF value and sets
its browser cookie. Board requests send it in `X-CSRF-Token`; mutations also
require exact Origin and JSON. An old session's CSRF is rejected after account
switching, including GETs, preventing old-account requests from being admitted
under a new cookie. The adapter checks authority before and after the request
and discards switched-account results. UI confirmations are bound to the exact
session CSRF as well as account, including a new login to the same account.
Existing login/logout form checks remain.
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
The additional management phase verifies explicit source selection/destination
confirmation, a committed import whose browser response is deliberately lost,
per-source retry without duplication, stale deletion rejection and deleted-import
non-resurrection. It uses separate native-clock quota windows before/after and
trusted second-device UI activity (or explicit continuation when warned), so the
longer suite does not accidentally expire the device later asserted alive after
another device logs out. Provider rate and idle policies remain unchanged.
The task-owned cleanup contract below is unchanged.
The dense board verification phases are separated by a 61-second quiet window
to respect the real provider's 100-introspections-per-60-seconds policy.
The verifier installs a test-only interval gate before navigation and pauses only
periodic callbacks during these boundaries, preserving mounted editors, native
clocks, in-flight responses and React's task queue. Disabling script execution
can lose React scheduler callbacks when an in-flight response dispatches state;
a real-browser regression covers this case and subsequent outage feedback.
The gate prevents background session polls from keeping either quota window hot.
It first allows ten seconds for
in-flight upstream calls, then the full 61-second quiet window.
The same gate separates management from the later logout checks; the verifier
requires a fresh successful authenticated lifecycle response before proceeding.
`authority-requests.json` records sanitized browser endpoint counts, peak
requests per minute, relative timings, statuses and numeric retry headers across
participating contexts. It omits cookies, bodies, query strings and board IDs.
Provider limits and authoritative admission remain unchanged; the verifier
does not retry mutations. Real throttling is an explicit unavailable response,
not anonymous access or a successful save; recheck after the authority recovers.

## Source and protocol contract

The harness downloads official `wintermuted/player-character` source at
[`127334fb9ab51b0419814d023583cfe99607ab5f`](https://github.com/wintermuted/player-character/commit/127334fb9ab51b0419814d023583cfe99607ab5f),
including usernames, idle controls, the activity bridge, shared-account deletion
and the React provider homepage.
The source is task-local, ignored, and never added to this repository.
Its `docs/local-oidc.md`, `apps/identity/src/seed-clients.ts`,
`apps/identity/src/local-tls.ts`,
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

## Commands from this repository's worktree root

Docker's Linux engine and terminal `wintermuted` GitHub credentials are required.
Each command is one line. Setup generates a GUID Compose project, four free loopback ports,
separate application database credentials and ignored state.

The examples use PowerShell on Windows. On Linux and macOS, see
[Linux and macOS](#linux-and-macos) for the equivalent commands.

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

### Linux and macOS

`local.ps1` runs on PowerShell 7 (`pwsh`) on every platform. Install
[PowerShell 7](https://learn.microsoft.com/powershell/scripting/install/installing-powershell),
Docker (Docker Desktop, or Docker Engine with the Compose plugin on Linux), the
GitHub CLI signed in as `wintermuted`, Node and `tar`. Then use the
`local.sh` wrapper, which passes its arguments to `local.ps1` unchanged:

```bash
./packages/server/scripts/local.sh setup
./packages/server/scripts/local.sh start
./packages/server/scripts/local.sh stop
./packages/server/scripts/local.sh verify
```

For the actual application, run Vite in one terminal and `start` in another:

```bash
VITE_LOCAL_IDENTITY=1 VITE_BASE_URL=/ npx --no-install vite --config packages/app/vite.config.mts packages/app --host 0.0.0.0 --port 32100 --strictPort
```

```bash
./packages/server/scripts/local.sh start -UiPort 32100
```

Pass `-StateDirectory` an absolute path such as `"$HOME/life-identity-b"`.

The script checks which engine `docker info` reports:

- **Docker Desktop** (macOS, Windows or Linux) resolves `host.docker.internal`
  and maps bind-mount ownership itself, so nothing changes.
- **Docker Engine on Linux** gets `compose.identity.linux.yaml` for `start`,
  `stop` and `verify`. It routes `host.docker.internal` to the host gateway so
  the BFFs can reach Vite, and runs certificate/client provisioning and both
  BFFs as your UID/GID (from `id -u`/`id -g`, or `LOCAL_UID`/`LOCAL_GID` if
  set), so owner-only secrets and keys stay readable and removable by you.
  `setup` and `verify` pre-create the provider's `tls` and `clients` mounts so
  Docker does not create them as root.

On Linux Engine, a host firewall (for example `ufw`) must allow the Docker
bridge to reach the Vite port; it still must not be exposed publicly. Rootless
Docker and other engines (Podman, Colima) are untested: their UID mapping
differs and they may need the overlay's settings adjusted.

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
a manual dispatch option. It runs Chromium from the lockfile's
`mcr.microsoft.com/playwright` image as a Playwright server on the runner's
network, rather than installing Chromium and its system libraries through apt;
the verification scripts connect to it through `PLAYWRIGHT_WS_ENDPOINT` and
otherwise launch a local Chromium. It provisions the pinned real
provider, inbox, separate PostgreSQL databases and both BFFs, then exercises
registration/verification, login/consent, SSO, restart persistence, callback
security, confirmed logout/device isolation, and React anonymous/account/outage
flows with local storage preservation, plus the explicit private-board matrix
described above. CI also checks the current static
account route makes no session requests; historical before screenshots remain
local PR evidence rather than a dependency on an old commit in CI.
Browser Back/BFCache recovery remains
covered by the component regression, not a real browser restoration assertion.

The real-provider verifier requires the actual signed-in `preferred_username`
in both the API response and the accessible menu trigger by default.
`LIFE_EXPECT_PREFERRED_USERNAME=0` is an explicit legacy diagnostic override,
not the acceptance configuration. Unit tests retain fallback-label coverage
for older encrypted sessions without username metadata.

The private provider requires the repository Actions secret
`PLAYER_CHARACTER_READ_TOKEN`: a dedicated wintermuted-owned fine-grained token
with **read-only Contents** access to `wintermuted/player-character`. The
workflow fails explicitly if it is missing; the default repository
`GITHUB_TOKEN` cannot read that other private repository. Do not reuse a broad
terminal credential. Fork PRs cannot receive the secret: run them from a trusted
maintainer branch after reviewing the code, never via `pull_request_target`.

CI uses `-Ci` only with disposable verification on Ubuntu runners. Like any
Linux Docker Engine host, it applies `compose.identity.linux.yaml` for
host-to-Vite access (`-Ci` forces it). Docker Desktop resolution and file
ownership are unchanged. CI pre-creates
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

### Paired idle-session integration, 2026-12-07

After the dedicated-endpoint correction, all 26 full real-provider gates passed
in disposable project `life-identity-43fc30cb9609`, using the same baseline plus
provider patch SHA-256
`e92d3b033620d096abaf7ae0af364ae2ecae7c7774d71a87232c655b68694758`
from provider PR #24 review head
`27442474568d6f047292e09c8cfb95bfad7f6a0c`.
Evidence is retained in
`tmp/life-verify-2402466257bb4f6995b7bdc50898ec6a/evidence`.
All owned containers, volumes and private runtime files were removed.
The outage tests stopped each real service after the board-list request began,
before forwarding it, so background session polling could not hide the clicked
control first. Both authority and database outage/recovery assertions passed.
The focused regressions passed 53 frontend/editor tests and eight
protocol/lifecycle tests; the in-flight-read review thread was resolved.

Workspace and BFF CI passed at consumer revision `7804176`. Ordinary browser
run `47982837777` passed the restart/outage protocol gates and then failed closed
because the immutable baseline lacks activity discovery. This remains a
provider-main publication/pin dependency, not paired-source acceptance failure.
Do not merge until the provider lands, its immutable main commit is pinned and
ordinary pinned verification passes.

Before the provider's metadata-only endpoint correction, the full verifier
passed all 26 gates in disposable project
`life-identity-840e8572d3bd`, using baseline `b11961f1b6f5661e236888536086182b91060b14`
plus explicitly applied provider patch SHA-256
`902fe5530abcc9d5353cda6d70ba557663e75df9c8b93faeae43aa1a82707ba4`.
This is historical paired-source evidence, **not acceptance of the immutable
baseline alone or of the subsequent dedicated-endpoint correction**.

Existing callback/security, restart, missed-callback, outage, board persistence,
two-account isolation and logout gates remained intact. The added gates exercised
real visible activity, non-extending reads, final-minute warning/continuation,
concurrent token renewal, expiry and cross-app logout with the mounted editor
and other device preserved. Desktop/mobile warning captures were inspected,
including an explicit no-clipping check for the mobile continuation action.
The focused suite also passed independently; 49 frontend/editor tests and seven
protocol/lifecycle tests passed.

Sanitized results/screenshots remain in
`tmp/life-verify-43f2c3a184cc42849dab740fb90f168b/evidence`.
All owned containers, volumes and private provider/identity/BFF files were
removed. Publication of the provider bridge and its final immutable pin remain
required before ordinary pinned local/CI acceptance.

Historical December 5-6 evidence below used provider revision
`943e5daf20aad1cacf736b3020bcde49e3cb7769`, not the updated baseline or
unpublished activity bridge. Those results are not lifecycle acceptance.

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

Future slices require separate approval for hosted enrollment,
ingress, secret rotation, retention/restore, operational readiness and deployment.
Automatic synchronization, LWW, offline replay and first-login backfill in
the historical backend discovery plan are explicitly superseded.
