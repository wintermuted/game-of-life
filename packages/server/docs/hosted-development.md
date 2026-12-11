# Hosted-development Game of Life consumer

## Status and approval boundary

The [canonical rollout plan](../../../docs/plans/hosted-development-rollout.md)
owns current sequencing, missing CI stages, protected inputs and completion
evidence. The [ADRs](../../../docs/adr/README.md) explain accepted architecture
and proposed lifecycle mechanisms. This runbook describes existing contracts;
operator-action descriptions below are requirements, not proof of CI automation.

The [infrastructure plan](https://github.com/wintermuted/game-of-life/actions/runs/48667315492)
and [user-dispatched infrastructure operation](https://github.com/wintermuted/game-of-life/actions/runs/48668614536)
succeeded at `d45fd82ae3fbe1215fa09ef35d19dfd8cd52e35c`.
Reconcile authoritative resource identifiers and operation outputs before further
mutations. Guarded [database lifecycle CI source](hosted-database.md) is now
available, but has not run against hosted resources. Hosted role/schema,
identity enrollment, runtime bindings and authenticated acceptance are unverified.
This is **not evidence of a deployed consumer**.

The user selected `https://game-of-life-development.wintermuted.workers.dev`
for same-origin UI+BFF, without a custom domain. The existing provider account
is `a309a3b40a4ea0e79eb00215b827da37`; pinning that known account in source is
not authorization to allocate consumer resources. The user accepted the
combined $10/month planning target and added a container alert; that alert is
not a hard spending cap. Current Neon quota/cadence verification, protected
operator inputs, isolated database credentials and confidential-client issuance
are separate prerequisites. Documentation/source review never authorizes a live
operation. GitHub Pages remains an anonymous static demo, not a BFF.
All repeatable hosted operations belong in CI; operators retain vault custody,
enter scoped secrets and explicitly approve mutations. Local SQL/cloud execution
is not a rollout prerequisite.

Historical context: on 2026-12-09 this consumer repository had no
`hosted-development` environment,
no repository variables and only its existing provider-read token secret.
The session had no Cloudflare API token, Neon API token, database password or
issued client secret. The previous provider deployment session was archived;
do not recover credentials from its removed worktree or archived files.
Subsequent setup created `hosted-infrastructure` inputs, recovery public-key
configuration and dedicated consumer R2 storage. The observed `hosted-development`
environment has only the deployment token secret name, no release variables
and no environment protection rules. Refresh metadata before release; secret
names do not prove credential validity.

The identity deploy owner confirmed this public issuer on 2026-12-08:
`https://player-character-hosted-development.wintermuted.workers.dev/api/auth`.
That owner's anonymous HTTPS/discovery evidence is not evidence of this
consumer's sign-in, persistence, logout, expiry or deletion.
Historical provider lifecycle source was merged at `70e00845fe0105fb9e19f7200d78152af9e57510`,
but the provider peer reported its last live release still at `e75ac53` on
2026-12-09: renewal/activity and scheduled deletion were not yet live.
These reports are not current deployment evidence; obtain a
fresh provider-owned release/enrollment/scheduler handoff.

The implementation follows the provider's tracked Cloudflare native
`DurableObject.ctx.container` architecture (provider source
`e75ac53f8a147b4c3d101eb6e3febf4f7b3cb0e9`), not the legacy Containers SDK.
One fixed `life` object starts one named `life` image on the `basic` instance
class. The object sets a 120-second inactivity timeout. This is not a spending
cap: request traffic, polls and callbacks can keep it alive. Warn before likely
combined-budget exceedance; do not upgrade the existing subscription or Neon
Free plan implicitly.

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
name, account, hostname/route or populated runtime configuration. The release
helper pins the selected consumer Worker `game-of-life-development`, origin,
issuer and known account; an operator must supply the actual issued client ID
and approved isolated database endpoint/name. Do not copy identity credentials.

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

Consumer IaC is defined in
[`infra/terraform/hosted-development`](../../../infra/terraform/hosted-development/README.md).
Terraform owns a **new dedicated consumer Neon Free project**, its initial
branch/database/bootstrap admin and fixed 0.25-CU compute in Oregon on PG17.
Set scaling through project defaults and omit `primary_compute` configuration:
the pinned provider's nested create-time updater can PATCH an empty branch ID.
Computed endpoint outputs remain available without configuring that block.
It never owns, imports or changes identity's project/resources or the existing
Player Character R2 state bucket. The consumer backend references the separately
operator-created private `game-of-life-terraform-state` bucket, with dedicated
bucket-scoped S3 credentials. Create that backend before the first plan; this
module never creates or manages it. The user selected this instead of PR #133's shared branch.
Do not create a duplicate project in the UI or auto-transition previously applied
shared-database state. Restricted application roles, passwords
and migrations remain separately approved SQL operations through database CI;
Wrangler remains the
sole Worker/DO/container release owner. The runbook covers separate locked R2
state, recovery, exact credential destinations and reviewed plan/apply order.
Infrastructure workflow evidence is linked above. Reviewing source or this
runbook does not authorize another live plan, apply or release.

The **Reviewed consumer infrastructure** manual workflow uses the
existing `hosted-infrastructure` environment's `NEON_API_KEY`,
`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `NEON_ORG_ID` variable.
It does not need `HOSTED_RUNTIME_SECRETS`. Plan and apply are separate user
dispatches: apply requires the successful first-attempt plan run, exact source
and saved-plan SHA-256 from its GitHub summary, fresh quota/recovery attestations
and explicit `APPLY` confirmation. No automatic apply exists. Sensitive
plans/state transfer only through the dedicated private R2 bucket's consumer prefix,
never ordinary GitHub artifacts/logs; source/state/provenance/ownership changes
fail closed. Current environment metadata has no independent reviewer or branch
protection: the separate authorized user dispatch is the approval boundary.
See the IaC runbook for storage/recovery limits and exact operator instructions.
No live workflow execution is authorized by adding this source.
Apply additionally requires the nonsecret `TERRAFORM_RECOVERY_PUBLIC_KEY`
environment variable, with its RSA private key held only in the operator vault.
Latest local `errored.tfstate` is preserved before any stale remote-state backup;
if private R2 transfer fails, only an authenticated encrypted envelope may be
uploaded as a seven-day emergency artifact. Local cleanup waits for successful
transfer; dual-storage failure or runner termination can still lose recovery.
See the IaC runbook for public-key setup and offline decryption; never store the
private key in CI or blindly rerun a partially completed creation.

Use an independently approved consumer database, not identity's database,
roles or connection string. The guarded database CI, explicitly
approved by an operator,
must provision `life_migrator` and `life_runtime` without superuser, role
creation, database creation or inheritance of owner privileges. Enable LOGIN
only after isolation checks. Grant schema USAGE/CREATE to `life_migrator` so it
owns the tables it migrates; revoke public schema creation and deny runtime DDL.
Keep runtime restricted to CONNECT/schema USAGE plus the table-specific grants
in migrations 1-4. Runtime has no general UPDATE grant.

The identity Neon project `late-sky-16729029` and its branch
`br-shy-wind-bfz4jglu` stay independent and are not consumer targets.
An active owner must freshly confirm **organization capacity for another Free
project** and its compute quota before a separately approved plan/apply.
Use an organization-scoped Neon API key for creation, narrowed afterwards where
supported. Retain the Free plan's default 300-second suspension, without custom
endpoint timeout overrides; verify the actual default/idle suspension after
creation, not from mocked plans. Do not upgrade a plan or assume the container
budget alert enforces the combined $10/month target.

The new project's generated privileged `life_bootstrap` admin is operator-only.
The pinned provider persists metadata rather than generated passwords, but its
creation API response can contain credentials: prohibit Terraform/provider HTTP
debug logs. Recover/reset the admin credential only through a separately approved
Neon operator flow directly into the vault. Never use it as runtime/migrator,
add it to Terraform output/state intentionally or recover it from archived files.

`packages/server/sql/bootstrap-hosted.sql` is the one-time bootstrap entry point
run by separately approved database CI after creation. It requires the explicit
`consumer_db` psql variable to match the connected database, refuses provider
and system database names, creates fresh NOLOGIN least-privilege roles and
revokes PUBLIC database/schema privileges. Existing role names fail instead
of being silently adopted. It creates no database and embeds no passwords.
Both operator scripts raise SQL exceptions on refusal, so `ON_ERROR_STOP`
returns a nonzero process status instead of reporting a successful preflight.
Role names are branch-wide in Neon: the consumer project contains no identity roles.
Keep the bootstrap owner for administration; migrations own their created
tables through `life_migrator`'s schema CREATE grant.

Before enabling LOGIN, database CI runs `verify-hosted-isolation.sql` on the consumer database
with explicit `consumer_db=game_of_life`. It checks local role attributes,
runtime DDL denial, no PUBLIC CONNECT and absence of identity roles/database.
Independent Neon projects cannot inspect one another's PostgreSQL metadata.
Separately, a provider-controlled coordinated job must run
`packages/server/scripts/verify-hosted-projects.ts` with temporarily supplied
protected `CONSUMER_PGHOST` / `CONSUMER_PGPASSWORD` and `IDENTITY_PGHOST` /
`IDENTITY_PGPASSWORD`. It first proves each runtime's own-project query,
then requires real **authentication rejection in both foreign directions**
using the other runtime credential and the target's actual database.
Network, TLS, missing-database errors and unexpected admission fail closed.
It forces certificate verification/channel binding and never enables hosted
local-transport flags. Supply direct endpoints, clear temporary provider
credentials afterwards and never put them into consumer CI/Worker secrets.
These are mandatory operator gates; CI's independent disposable clusters and
mock plans are not hosted credential evidence.
Initialize separate role login passwords via the approved operator/vault,
never tracked SQL, shell history, chat or workflow artifacts.

Database CI runs the existing
`packages/server/src/migrate.ts` entry point as a separate explicitly approved
operation using the **direct** TLS database endpoint and:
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

The selected origin is approved; issuance and resource approval are still
separate gates. Register exactly these endpoints on
`https://game-of-life-development.wintermuted.workers.dev`:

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

The provider-owned enrollment CI needs an existing verified active administrator, direct
`identity_migrator` credentials, the persistent provider auth secret and
off-machine secret recovery. Its `scripts/register-hosted-client.ts` operator
flow requires explicit registration approval and writes a new protected output,
not console credentials. That output-file flow is not yet a CI-compatible
credential custody/handoff solution: resolve it in the provider repository
before enrollment. Never publish issued credentials as workflow artifacts.
Transfer only the actual issued client ID, client
secret and dedicated cleanup secret through the operator/vault to consumer CI.
Provider `HOSTED_SESSION_CLIENTS` and matching `HOSTED_DELETION_APPS` must use
that issued ID and cleanup secret. The provider-only deletion runner secret
must never enter this consumer. Provider migration/grants and lifecycle release
must precede authenticated consumer acceptance.

## CI release and acceptance gates

The existing identity-BFF workflow now checks the native Worker API and builds
the dedicated hosted image in CI without deployment secrets. Local
lint/typecheck/build is deliberately not required. The root Docker context is
allowlisted and excludes credentials and unrelated workspace data.

The existing registered identity-BFF workflow includes a manual release
path, default **off**, restricted to `master`. The evidence baseline contains
no confirmed consumer release.
An active owner must review actual `hosted-development` protection and
deployment-branch settings. Recommend master restrictions and reviewers where
supported; the separate explicit owner dispatch remains the approval boundary
when an independent reviewer is unavailable. Do not claim reviewer protection
is present when metadata shows none.
The owner records actual approved spending/account scope in its protected
`HOSTED_APPROVAL_REFERENCE` variable; an arbitrary workflow checkbox is not
spending approval. Dispatch must match that exact reference and explicitly
approve the immutable release source and exact database target. The
[stage-D evidence contract](hosted-release-evidence.md) replaces the old combined
readiness checkbox with authenticated canonical database verify and provider
enrollment/isolation run references. Missing producers or hosted evidence block
release; this source change does not establish hosted readiness.
Do not populate the approval variable while approval is pending.

Protected environment inputs:

| Binding                        | Type     | Contents                                                                                     |
| ------------------------------ | -------- | -------------------------------------------------------------------------------------------- |
| `HOSTED_APPROVAL_REFERENCE`    | Variable | Existing operator-recorded spending/account approval                                         |
| `HOSTED_INPUTS_JSON`           | Variable | `{accountId, workerName, life}` with exact target and the six public runtime keys above      |
| `HOSTED_RUNTIME_SECRETS`       | Secret   | JSON object with exactly the five consumer secrets above                                     |
| `CLOUDFLARE_API_TOKEN`         | Secret   | Approved account-scoped Worker/Containers deployment token, no identity/database credentials |
| `PROVIDER_EVIDENCE_READ_TOKEN` | Secret   | Dedicated provider-repository read-only GitHub evidence credential; never a runtime secret   |

Use the real issued client ID, pooled Neon host, isolated database and
`life_runtime`; placeholders cannot be deployed safely. No migrator password
or provider auth/runner secret belongs in any consumer runtime binding.
Do not rotate the storage key while filling or updating these inputs.

Both CLI entry points refuse local execution, reruns, mismatched approval,
unverified source/target-bound evidence, missing owner custody/policy attestation
and non-master/manual CI context. Preparation validates public and
private allowlists, masks runtime secrets and writes an ignored public Wrangler
configuration plus a new mode-0600 secret file under `RUNNER_TEMP`, outside the
image build context. Deployment freshly reauthenticates prerequisite evidence
and revalidates exact public inputs, reviewed template and source revision before
pinned Wrangler 4.169.0 deploys. Revision `github.sha.run_id.1` forces replacement
on secret/config rotations; uncertain deployments are never retried automatically.
The job waits for server/storage, Worker/image and disposable database-isolation
gates, checks out immutable source and serializes non-cancelling deployment.
Secrets are scoped to preparation/deployment steps, never dependency install
or anonymous verification. Cleanup always removes the named runner files.
No release step migrates databases or applies Terraform.

If deployment fails or is interrupted, inspect actual Worker/container state
before retrying a mutation. Anonymous verification performs only HTTPS GETs and
is not sign-in/lifecycle acceptance. CI has not yet run this new release path
or its additional SQL checks; no new image/release claim is made from local
focused tests. Local Docker was unavailable during preparation.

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
