# Local Game of Life identity BFF

This slice adds an independent PostgreSQL-backed server. It does **not**
connect the React application to identity, change navigation, persist boards
remotely, import local records, or modify Pages/Storybook/preview deployment.
Anonymous play and synchronous `packages/api/src/browserStorage.ts` remain
unchanged. Diagnostic forms are server-only probes, not application account UI.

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

## PowerShell commands from any working directory

Docker's Linux engine and terminal `wintermuted` GitHub credentials are required.
The checkout path below is this assignment's isolated worktree. Each command
is one line. Setup generates a GUID Compose project, four free loopback ports,
separate application database credentials and ignored state.

```powershell
& "C:\Users\jnyeholt\.copilot\repos\copilot-worktrees\game-of-life\wintermuted-scaling-chainsaw\packages\server\scripts\local.ps1" setup
```

```powershell
& "C:\Users\jnyeholt\.copilot\repos\copilot-worktrees\game-of-life\wintermuted-scaling-chainsaw\packages\server\scripts\local.ps1" start
```

```powershell
& "C:\Users\jnyeholt\.copilot\repos\copilot-worktrees\game-of-life\wintermuted-scaling-chainsaw\packages\server\scripts\local.ps1" stop
```

```powershell
& "C:\Users\jnyeholt\.copilot\repos\copilot-worktrees\game-of-life\wintermuted-scaling-chainsaw\packages\server\scripts\local.ps1" verify
```

Verification additionally requires installed workspace dependencies and
Playwright Chromium. If dependencies are missing:

```powershell
Push-Location "C:\Users\jnyeholt\.copilot\repos\copilot-worktrees\game-of-life\wintermuted-scaling-chainsaw"; try { npm ci } finally { Pop-Location }
```

If Playwright reports a missing executable:

```powershell
Push-Location "C:\Users\jnyeholt\.copilot\repos\copilot-worktrees\game-of-life\wintermuted-scaling-chainsaw"; try { npx --no-install playwright install chromium } finally { Pop-Location }
```

`start` prints exact A/B/inbox URLs and preserves state on repeat invocation.
Use `-StateDirectory "C:\absolute\ignored\directory"` consistently for another
independent instance. Never point it at an identity checkout or existing
preview. `stop` preserves volumes. `stop -RemoveOwnedState` removes only the
manifest's GUID project's volumes; it does not delete arbitrary directories.
`verify` defaults to a new task-owned state/project, uses separate headless
browser contexts, and tears down only that project's containers/volumes.
Sanitized evidence is written under its `evidence` directory.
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
selected import, application account/navigation UI and hosted enrollment,
ingress, secret rotation, retention/restore, operational readiness and deployment.
Automatic synchronization, LWW, offline replay and first-login backfill in
the historical backend discovery plan are explicitly superseded.
