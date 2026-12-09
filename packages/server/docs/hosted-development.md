# Hosted-development Game of Life consumer

## Status and approval boundary

This is **consumer runtime and ingress code, not a deployed consumer**. There is
no approved Game of Life hostname, Worker/account allocation, container spending
limit, Neon database or registered confidential client in this repository.
Do not deploy the example unchanged or infer approval from the identity
provider's resources. GitHub Pages remains an anonymous static demo, not a BFF.
No Terraform apply, DNS mutation, paid resource creation or deployment is part
of these changes.

The identity deploy owner confirmed this public issuer on 2026-12-08:
`https://player-character-hosted-development.wintermuted.workers.dev/api/auth`.
That owner's anonymous HTTPS/discovery evidence is not evidence of this
consumer's sign-in, persistence, logout, expiry or deletion.

The implementation follows the provider's tracked Cloudflare native
`DurableObject.ctx.container` architecture (provider source
`e75ac53f8a147b4c3d101eb6e3febf4f7b3cb0e9`), not the legacy Containers SDK.
One fixed `life` object starts one named `life` image on the `basic` instance
class. The object sets a 120-second inactivity timeout. This is not a spending
cap: request traffic, polls and callbacks can keep it alive. Approve an
independent consumer budget before enabling it.

## Runtime and trust boundary

The Worker accepts only the configured canonical HTTPS app origin and hides
public `/health`. It strips caller-supplied host, proxy and `x-life-*`
assertions, then supplies a dedicated ingress secret, canonical forwarded host
and HTTPS protocol. The BFF checks all three before any hosted route, including
internal health, OAuth callbacks, cleanup and board APIs. No arbitrary proxy
hop, forwarded IP or browser header is trusted to select a URL. TLS terminates
at the Worker; container HTTP port 3000 is only used through this authenticated
edge contract. Hosted mode never opens the local port 3443 TLS listener or
loads local certificates.

`GAME_OF_LIFE_RUNTIME=hosted` rejects all `LOCAL_*` variables, client/password
files and unverified TLS. The runtime cannot receive migrator credentials.
The packaged UI is served on this same origin. Startup snapshots an allowlist
of regular public assets in memory, excluding symlinks, hidden paths and source
maps. Requests only select those assets or the fixed SPA entry point; no
request-derived path reaches the filesystem. Restart to pick up packaged asset
changes. Its dedicated Vite production
mode is `hosted-development`, with `VITE_HOSTED_IDENTITY=1` and
`VITE_BASE_URL=/`. Ordinary Pages, Storybook and production builds keep identity
disabled. The Vite configuration rejects mixing the hosted opt-in with local
identity or a non-root base. API calls remain relative and same-origin; there
is no cross-origin cookie/CORS workaround.

The existing local Compose/Vite harness remains independently opt-in and keeps
its separate local callback listener. Native session quotas, idle deadlines,
warning/continuation, PKCE/state/nonce, Origin/CSRF checks, encrypted token
storage and exact issuer/subject ownership are unchanged.

## Explicit configuration

`packages/server/cloudflare/wrangler.example.json` intentionally has no Worker
name, account, hostname/route or populated runtime configuration. An operator
must supply approved values; do not substitute a guessed hostname.

`vars.LIFE_CONFIG` accepts exactly these nonsecret keys:

| Key                      | Required value                                     |
| ------------------------ | -------------------------------------------------- |
| `GAME_OF_LIFE_ORIGIN`    | Approved canonical HTTPS consumer origin, no path  |
| `GAME_OF_LIFE_ISSUER`    | Exact approved provider issuer ending `/api/auth`  |
| `GAME_OF_LIFE_CLIENT_ID` | Actual enrolled confidential-client identifier     |
| `PGHOST`                 | Consumer's approved pooled PostgreSQL TLS endpoint |
| `PGDATABASE`             | Separate persistent consumer database              |
| `PGUSER`                 | `life_runtime`                                     |

`vars.CONFIG_REVISION` must be a nonempty operator-controlled revision
(`A-Z`, `a-z`, digits, dot, underscore or hyphen; at most 64 characters).
Change it with every public configuration **or secret rotation** so a running
container is replaced instead of retaining old credentials. DO storage contains
only that revision, never secrets. Image changes also replace the container.

Provision five independent managed Worker secrets:
`GAME_OF_LIFE_CLIENT_SECRET`, `GAME_OF_LIFE_STORAGE_SECRET`,
`GAME_OF_LIFE_EDGE_SECRET`, `GAME_OF_LIFE_CLEANUP_SECRET`, `PGPASSWORD`.
The storage, edge and cleanup values must each contain at least 32 random bytes,
base64url encoded; never reuse these values, provider secrets or database
credentials. The cleanup bearer must exactly match the provider's enrollment.
Do not regenerate the storage key on release: it encrypts durable sessions and
binds pseudonymous cleanup records. Rotation needs an explicit migration plan.

Worker secret bindings become container environment variables at start, never
Docker build arguments, source files, image layers or DO storage. The Worker
adds only fixed `NODE_ENV=production`, `GAME_OF_LIFE_RUNTIME=hosted`,
`GAME_OF_LIFE_ASSETS=/app/public`, `PG_TLS=require`; it does not forward arbitrary
environment keys. Errors omit credential values.

## Persistent database and migration

Use an independently approved consumer database, not identity's database,
roles or connection string. An operator with database administration rights
must create `life_migrator` and `life_runtime` as separate login roles without
superuser, role creation, database creation or inheritance of owner privileges.
Make the consumer schema owned by `life_migrator`; revoke public schema creation
and deny runtime DDL. Keep runtime restricted to CONNECT/schema USAGE plus the
table-specific grants in migrations 1-4. Runtime has no general UPDATE grant.

Run the existing `packages/server/src/migrate.ts` entry point as a separate
operator action using the **direct** TLS database endpoint and:
`GAME_OF_LIFE_RUNTIME=hosted`, `PG_TLS=require`, `PGHOST`, `PGDATABASE`,
`MIGRATION_USER=life_migrator`, `MIGRATION_PASSWORD`.
It does not need client, cleanup, storage or ingress secrets. Do not copy
migrator credentials into Worker secrets or run DDL at application startup.
The runtime uses the pooled endpoint with at most five connections,
certificate verification, SCRAM channel binding and bounded query timeouts.
Readiness requires schema migration 4 and the packaged UI entry point.

Boards, import receipts, encrypted sessions and deletion fencing stay in
PostgreSQL across image replacement and container suspension. Keep the existing
30-day pseudonymous acknowledgment/tombstone pruning policy: prune at startup
and every minute while running. Suspended containers do not run Node timers;
an expired record is removed at the next wake, not at an absolute wall-clock
deadline. Any stricter deletion SLA needs separately approved scheduling and
backup retention. Do not claim backup deletion before the selected Neon
restore/retention policy is documented.

## Provider enrollment

Once the consumer origin is approved, register exactly these endpoints:

| Purpose                           | Exact suffix on approved app origin |
| --------------------------------- | ----------------------------------- |
| Authorization callback            | `/callback`                         |
| Post-logout callback              | `/logged-out`                       |
| Signed back-channel logout        | `/backchannel`                      |
| Dedicated-service account cleanup | `/api/account-cleanup`              |

Registration must enable both existing session-activity and session-renewal
extension grants using the provider's separate hosted client allowlist and
hosted registration metadata. Do not enable provider local mode or register
the hosted client as local app a/b. The public issuer's trusted activity
discovery URI must still match `/api/auth/oauth2/session-activity`.

The provider operator must separately enroll the cleanup URL, actual client
ID and dedicated cleanup bearer, then enable its hosted deletion scheduler.
The consumer has no provider runner secret. Cleanup accepts the unchanged v1
UUID/exact issuer/immutable subject/requestedAt contract and acknowledges only
after atomic purge; it does not follow redirects or accept browser credentials.
Retries remain idempotent and fenced against late admissions/board writes.

## CI release and acceptance gates

The existing identity-BFF workflow now checks the native Worker API and builds
the dedicated hosted image in CI without deployment secrets. Local
lint/typecheck/build is deliberately not required. The root Docker context is
allowlisted and excludes credentials and unrelated workspace data.

An actual release workflow is intentionally **not enabled** before target and
budget approval. Mirror the identity owner's protected, manually dispatched
release pattern when approval arrives: exact immutable checkout, existing
test/typecheck/image gates, environment-bound account/API credentials and
runtime secrets, serialized non-cancelling deploy, mode-0600 ephemeral secret
files outside the image context, unconditional cleanup and no migration or
Terraform apply in the image release. Use pinned Wrangler 4.169.0 from the
standalone Cloudflare lockfile. Do not deploy from a local image build.

Before calling this milestone deployed, record the actual Worker version,
container digest, consumer URL, exact enrollment and release revision, then
verify using real HTTPS and disposable test identities:

1. Anonymous play works; app responses have secure host-only HttpOnly SameSite
   cookies, HSTS and no token/profile leaks or public health route.
2. Real provider sign-in returns through the exact callback; browser-bound
   state/nonce/PKCE rejects replay, foreign Origin/CSRF and unregistered URLs.
3. Explicit saved-board create/list/load/update/import/delete survives container
   restart; another subject cannot access it and local drafts remain intact.
4. Native 15-minute idle expiry, visible trusted activity, final-minute explicit
   continuation, quotas and outages behave like the existing local suite.
5. Real provider logout reaches `/logged-out` and signed `/backchannel`;
   replay, wrong audience/issuer/signature and late admissions remain rejected.
6. Provider-scheduled deletion calls only the enrolled cleanup URL; loss/retry
   and atomic purge work, the other account stays intact and stale traffic
   cannot recreate removed boards/sessions. Check retention/backup limits.

Until those checks run against provisioned resources, report **code-ready,
deployment and authenticated hosted acceptance blocked**, not hosted success.
