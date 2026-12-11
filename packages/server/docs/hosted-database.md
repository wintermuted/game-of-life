# Hosted database lifecycle CI

The manual [Reviewed consumer database workflow](../../../.github/workflows/hosted-database.yml)
implements inventory reconciliation and separate database operations from the
[rollout plan](../../../docs/plans/hosted-development-rollout.md).
This is source readiness, not evidence that any hosted stage has run.
It does not enroll identity clients, deploy the application or prove
cross-project authentication isolation.

## Approval and ownership

Every dispatch must use current `master`, its exact full `source_sha`, the
original successful infrastructure **apply** run ID and the selected operation
typed in uppercase. Reruns, forks, PR events, bots and actors without repository
write access are rejected. Authority and current master are rechecked before
the database process starts.

All stages serialize with the infrastructure workflow; cancellation never
automatically retries a mutation. Bootstrap, LOGIN and migrations share the
existing database migration advisory-lock namespace and bounded timeouts.
Recommend environment reviewers and `master` restrictions where available;
explicit owner dispatch remains the approval boundary if independent review
is unavailable. Configure actual protection rather than assuming it exists.

Use the existing original apply run, not a new provisioning run. Its successful
first attempt must have the private R2 `state-after.tfstate` snapshot. Current
canonical state must match that snapshot byte-for-byte, with exactly the
dedicated `neon_project.consumer` and its approved database/host outputs.
Changed or missing ownership stops the workflow: no empty-state fallback,
Terraform initialization, import, reset or recreation is attempted.

## Stage 1: read-only preflight

After review, merge and successful CI, dispatch `operation=preflight`,
`confirmation=PREFLIGHT`, the current full source SHA and the original
`infrastructure_run_id`. Leave `target_sha256` and `approval_reference` empty.

The `hosted-infrastructure` job reuses its existing separate secrets
`NEON_API_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and its `NEON_ORG_ID`
variable. No database or application secrets are needed.
It reads private state and Neon inventory without connecting to PostgreSQL.
Neon must report the approved organization on Free (`free` or `free_v2`), one matching named project,
one initial branch/endpoint/database, Oregon/PG17, six-hour history, 0.25-CU
min/max and five-minute suspension: explicit `300` seconds or `0`, which applies
the verified Free plan's fixed five-minute default.
Duplicate named projects, extra targets, incomplete inventory, different owners,
paid plans, missing/malformed timeouts, disabled suspension (`-1`) or other
intervals fail closed.

Neon's [scale-to-zero documentation](https://neon.com/docs/guides/scale-to-zero-guide)
defines `0` as the plan default. This is not a missing value and is accepted only
alongside the existing Free-plan guard. Actual idle suspension still requires
separate observation.

The [Neon API specification](https://neon.com/api_spec/release/v2.json) marks
changing `passwordless_access` as **NOT YET IMPLEMENTED**; the pinned Terraform
provider also documents that setting it to `false` is unsupported. Inventory
does not require that field to be false.
Neon's [passwordless connection flow](https://neon.com/docs/connect/passwordless-connect)
requires Neon account authentication; it is not anonymous application access.
The BFF still requires its restricted database credentials, verified TLS and
channel binding; real authentication-isolation probes remain separate gates.

The summary exposes only allowlisted identifiers, direct/pooled hosts,
source/run and `Target SHA-256`. Review and retain that digest. It binds the
exact source, original apply, ownership state and target; source/state/target
changes require another preflight. It is not proof of actual sleep or live SQL
readiness. Preflight makes no direct SQL connection; management API queries
are not proof of zero cost or undisturbed compute sleep.

Successful inventory also prints `Target SHA-256: <digest>` to the job log.
Successful read-only inspection prints its validated roles/migration disposition
there too. Retrieve these with the GitHub CLI instead of a browser or manual
copy/paste:

```powershell
gh run view RUN_ID --repo wintermuted/game-of-life --log | Select-String -Pattern 'Target SHA-256:|Read-only inspection:'
```

Check the run's source, operation, attempt and successful conclusion before using
its output. These log lines are operator information, not readiness evidence or
approval to run another stage. Raw state, credentials and database subprocess
output remain withheld; only successful `verify` publishes readiness evidence.

## Scoped database inputs

Create/review the `hosted-database` GitHub environment only when ready for the
database stages. Record the actual separately approved operation scope in
variable `HOSTED_DATABASE_APPROVAL_REFERENCE`. Dispatch must match it exactly;
an arbitrary reference is not approval. Update it when approved scope changes.
Use a nonsecret reference of 1-160 letters/digits or `._:/-`, starting with a
letter/digit.

| Environment secret                   | Custody and use                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `HOSTED_DATABASE_ADMIN_PASSWORD`     | Existing `life_bootstrap` password, retrieved through the approved Neon/vault path; inspection, bootstrap and LOGIN only |
| `HOSTED_DATABASE_MIGRATION_PASSWORD` | Independent operator/vault-generated password for `life_migrator`; LOGIN and migration only                              |
| `HOSTED_DATABASE_RUNTIME_PASSWORD`   | Independent operator/vault-generated password for `life_runtime`; LOGIN and read-only verification only                  |

New migrator/runtime passwords require 43-128 base64url characters representing
at least 32 cryptographically random bytes, independently generated and stored
in the operator vault. CI validates format/distinctness, not actual randomness.
It neither generates real credentials nor publishes them. Never retrieve admin
credentials from Terraform state, logs or archived workspaces. Missing admin
custody requires a separately approved retrieval/reset decision, not recreation.

Dependencies install before credential injection. Only each selected stage's
passwords enter its process; GitHub, R2 and Neon API credentials do not enter the
SQL/migration child. The application runtime bundle receives none of the admin
or migration credentials. No credential-bearing artifacts or secret outputs exist.

## Separately dispatched database stages

For **each** operation below, supply the same reviewed source, original apply
run, reviewed `target_sha256`, the current approved reference and the matching
uppercase confirmation. A fresh inventory job repeats the ownership checks
before the database job. No stage chains into the next automatically.
The operator must review and record the earlier stage's successful run and
disposition before approving the next. The workflow rechecks live role/schema
preconditions but does not authenticate a chain of earlier SQL run references;
source/target-bound release evidence remains a separate rollout gate.

| Operation / confirmation                | Behavior                                                                                                                                                                                      |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inspect` / `INSPECT`                   | Read-only admin metadata query for role LOGIN disposition and migration metadata presence; useful after uncertain completion; not schema-version/grant/readiness verification                 |
| `bootstrap` / `BOOTSTRAP`               | Connects as `life_bootstrap`, runs existing bootstrap SQL in one transaction and checks isolation before commit; creates fresh restricted **NOLOGIN** roles only                              |
| `initialize-login` / `INITIALIZE-LOGIN` | Requires both restricted roles still NOLOGIN and local grants safe; sets independent SCRAM credentials and enables both roles atomically                                                      |
| `migrate` / `MIGRATE`                   | Connects as restricted `life_migrator`, checks LOGIN/isolation, then runs the existing transactional migrations 1-4 entry point over the direct TLS endpoint                                  |
| `verify` / `VERIFY`                     | Connects as `life_runtime` in a read-only transaction; checks exact schema versions, table ownership, table/column grants, no PUBLIC exposure and no elevated role/schema/database privileges |

Bootstrap refuses existing roles or any object belonging to the public schema,
including routines and standalone types; it does not adopt partial setup.
Schema-scoped default-privilege records (`pg_default_acl`) are metadata, not
existing application objects, and do not make an otherwise empty schema nonempty.
Neon may preconfigure these for its administrative role. Bootstrap preserves
them; defaults are specific to the role creating future objects, so the existing
administrator's defaults do not apply to tables created by fresh `life_migrator`.
The separate role and exact runtime-grant checks remain required.
Readiness rejects PostgreSQL 17 `MAINTAIN` and table/column grant options as well
as unexpected ordinary privileges. LOGIN is initialization, **not rotation**: already enabled or
mixed LOGIN states fail before credentials change.

[Neon requires plaintext passwords for SQL role initialization](https://neon.com/docs/manage/roles#manage-roles-with-sql);
it rejects precomputed SCRAM/MD5 verifiers, even though ordinary PostgreSQL accepts
them. The initializer binds the validated passwords over verified TLS into
transaction-local settings, then uses server-side `format(... %L ...)` to set the
two fixed roles. Submitted SQL text contains no password literals; the settings
expire on commit/rollback. `password_encryption` is set locally to
`scram-sha-256`, and the existing isolation checks still run before and after the
atomic initialization. No API password reset or privileged role creation occurs.

The database necessarily receives plaintext to initialize these credentials.
Provider-side bind-parameter logging, nested statements or error contexts may
record sensitive values; treat administrative/query history as protected and
review its access/retention. Do not claim that parameter binding prevents every
form of server-side logging. CI continues withholding all raw subprocess output
and never publishes credentials in logs or readiness artifacts.

All database transports verify TLS certificates/hostnames. Node connections
enable channel binding; `psql` bootstrap requires it with system CA trust.
No hosted path enables local HTTP, plaintext PostgreSQL or file-credential
exceptions. Migration and LOGIN are independent of application startup/release.

The success summary records source, run and target digest plus the selected
stage, never passwords, raw SQL/provider responses or state. `verify` is local
consumer database evidence only. Cross-project authentication denial remains
a provider-controlled coordinated gate; the provider password must not be
copied into this environment or consumer release.

## Nonsecret readiness evidence

Only a successful `verify` operation publishes the fixed
`hosted-database-evidence` artifact containing one `evidence.json`, retained for
one day without overwrite. Failed verification and every other operation publish
no database evidence artifact. The file is generated from allowlisted inventory
fields after the restricted runtime's TLS schema/grant check succeeds; it never
contains SQL output, credentials, raw state or provider responses.

The strict version-1 report contains `version`, `kind` (`database`), `repository`,
`workflow`, `sourceSha`, `runId`, `runAttempt` (1), `targetSha256`, `target` and
`schemaVersion` (4). The target contains, in canonical digest order, `projectId`,
`branchId`, `directHost`, `pooledHost`, `database`, `organization`,
`infrastructureRun`, `infrastructureSource`, `source` and `stateDigest`.
The digest is SHA-256 of that target's JSON representation.

The report alone is not approval or authenticated provenance. A release consumer
must authenticate its canonical GitHub workflow/run/artifact identity, immutable
source, successful first attempt, freshness and exact reviewed target. A new
source requires new preflight and verification. Consuming these checks remains
the separate release-evidence gate; this report proves neither earlier SQL-run
ordering nor provider enrollment, cross-project isolation or hosted acceptance.

## Failures and remaining gates

Subprocess/database details are withheld to avoid leaking credentials.
Failure, timeout or interruption may leave completion uncertain even if the
transaction committed. Stop and reconcile current state with reviewed
read-only evidence. A separately approved `inspect` dispatch reports fixed,
nonsecret role/migration dispositions without changing credentials or grants.
It connects directly to PostgreSQL and can wake compute; preflight uses
management APIs only.
Do not click rerun, automatically retry bootstrap/LOGIN,
rotate passwords or repair grants to force progress. A new approved migration
dispatch can safely skip already recorded versions, but only after resolving
uncertainty. There is no automatic schema down-migration, password recovery or repair
operation in this workflow.

Disposable CI exercises non-superuser role creation, SCRAM authentication,
LOGIN refusal, migrations, runtime DDL denial and grant-leakage detection.
That is not hosted execution. After database verification, the rollout still
requires provider lifecycle/enrollment and protected credential handoff,
cross-project isolation, runtime configuration, explicit release and hosted
authenticated acceptance.
