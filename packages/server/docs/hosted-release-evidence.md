# Hosted release evidence

## Status and boundary

This is the stage-D contract for the manual
[`server-identity.yml`](../../../.github/workflows/server-identity.yml) release.
It prepares code only: no SQL, enrollment, credential rotation, deployment or
resource creation is authorized by this document.

Release remains blocked until the database verify producer and provider
enrollment/isolation producer are reviewed and merged into their canonical
default branches, protected inputs are entered, and actual approved runs pass.
The database producer was prepared in PR #143; provider automation is owned by
`wintermuted/player-character`. This consumer does not implement their mutations.
Do not substitute disposable tests, summaries, screenshots, local JSON or old
successful infrastructure runs for their evidence artifacts.

## Required dispatch and protected inputs

The existing `hosted-development` environment retains
`HOSTED_APPROVAL_REFERENCE`, `HOSTED_INPUTS_JSON`, `HOSTED_RUNTIME_SECRETS` and
`CLOUDFLARE_API_TOKEN`. Public inputs and the five-secret runtime allowlist are
unchanged. No provider runtime, administrator, migration or deletion-runner
credential belongs in consumer deployment secrets.

Add the protected `hosted-development` secret `PROVIDER_EVIDENCE_READ_TOKEN`:
a dedicated wintermuted-authorized read-only GitHub credential restricted to
`wintermuted/player-character`, with Actions/Contents/Metadata read access for
workflow runs, artifact downloads and collaborator-permission lookups. This is
GitHub evidence access only, never provider runtime/database access; do not
reuse a runtime credential or widen the existing Contents-only E2E token.
Provision it separately through approved credential custody; missing or
insufficient access blocks release.

An authorized human explicitly dispatches **one new first attempt** on current
`master`, with:

| Input                            | Meaning                                                                                                          |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `deploy_hosted`                  | Explicitly `true`; validation-only dispatches remain nondeploying.                                               |
| `source_sha`                     | Full owner-reviewed current consumer `master` SHA.                                                               |
| `target_sha256`                  | Exact owner-reviewed digest from the database verify target below.                                               |
| `database_run_id`                | Successful canonical database **verify** run at `source_sha`.                                                    |
| `provider_run_id`                | Successful canonical provider **verify-enrollment** run.                                                         |
| `provider_source_sha`            | Full reviewed provider SHA shared by enrollment and its actual deployment.                                       |
| `approval_reference`             | Exact existing protected spending/account approval reference.                                                    |
| `confirmation`                   | Exactly `DEPLOY`, approving this revision/evidence/target, not just spending.                                    |
| `operator_attestations_verified` | Explicit owner review of custody, runtime credential matching and policy; not an automated readiness substitute. |

Both preparation and the deployment boundary authenticate evidence anew, before
writing private inputs or invoking Wrangler respectively. There is no saved
readiness flag or mutable local receipt that authorizes deployment. Moving
consumer master invalidates the approval. Reruns, changed source/target or missing
metadata require reconciliation and a new explicit review/dispatch, never an
automatic mutation retry.

The release job retains its protected environment, immutable checkout,
non-cancelling serialization, existing checks, pinned Wrangler and private-file
cleanup. A config/image/secret change receives `source.run.1`; never regenerate
the storage key as part of release.

## What authentication verifies

Consumer requests use the runner's repository-scoped GitHub job token with
`contents: read` and `actions: read`. All provider requests, including runs,
artifacts, deployment jobs and collaborator permissions, use only
`PROVIDER_EVIDENCE_READ_TOKEN`; neither credential falls back to the other.
The `run-tests.yml` reusable-workflow caller grants these read-only permissions
at its `identity-bff` job. GitHub validates the permission ceiling for every
callee job, including the manual deployment job when it is skipped; omitting
`actions: read` prevents the entire validation workflow from starting. This
permission does not enable deployment or pass deployment secrets to CI.
The provider credential is injected only into preparation/deployment verification
steps, never dependency installation or anonymous checks, and is never included
in public config or the five-secret runtime bundle.
Inaccessibility, missing permissions, expired artifacts, rate limits, network or
TLS failures block release. Do not copy a provider runtime credential to bypass
a metadata-access failure.

For each evidence run the verifier resolves the **actual canonical workflow ID**
from GitHub by its workflow path, not its friendly name, a manifest-supplied ID
or the consumer release workflow's ID. It requires the canonical repository and
head repository, exact reviewed SHA/default branch, manual event, completed
success, attempt 1, same human dispatcher/triggerer and currently verified
write/maintain/admin authority. Explicit authorized owner dispatch plus protected
approval is the boundary; no nonexistent independent review is inferred.

Database and enrollment runs must have started within six hours, with no future
timestamps. Each must still be the latest canonical manual default-branch
dispatch; even a later failed, read-only or queued dispatch supersedes the
evidence conservatively. A newer provider release-workflow dispatch also blocks
the referenced deployment until reconciled. This detects workflow-visible
supersession, not out-of-band provider or database changes.

Each evidence run must expose exactly one unexpired immutable artifact. GitHub's
authenticated artifact metadata must bind its run/repository/head SHA, and its
SHA-256 must match the downloaded ZIP. Signed HTTPS download redirects never
receive the GitHub bearer token. The reader permits only one `evidence.json`,
limits the archive to 64 KB and expanded JSON to 16 KB, checks ZIP CRC and rejects
duplicate JSON keys, extra entries/fields and malformed data. It reads via the
runner's Python standard library without extracting or executing files.

These are authenticated Actions provenance and byte-integrity checks, **not an
independent signature proving report truth**. The reviewed immutable producer
code is trusted to perform its documented checks. A later source change needs
new evidence; a mutable manifest cannot extend trust to unreviewed code.

## Database producer contract

Canonical repository/branch: `wintermuted/game-of-life` / `master`.
Workflow: `.github/workflows/hosted-database.yml`.
Artifact: `hosted-database-evidence`, containing only `evidence.json`.
Only successful restricted-runtime **verify** emits this exact v1 shape:

```json
{
  "version": 1,
  "kind": "database",
  "repository": "wintermuted/game-of-life",
  "workflow": ".github/workflows/hosted-database.yml",
  "sourceSha": "<reviewed consumer SHA>",
  "runId": "<decimal run ID string>",
  "runAttempt": 1,
  "targetSha256": "<64 lowercase hex>",
  "target": {
    "projectId": "<dedicated consumer project>",
    "branchId": "<consumer branch>",
    "directHost": "<direct Neon host>",
    "pooledHost": "<matching pooled Neon host>",
    "database": "game_of_life",
    "organization": "<approved organization>",
    "infrastructureRun": "<original apply run ID string>",
    "infrastructureSource": "<original apply SHA>",
    "source": "<reviewed consumer SHA>",
    "stateDigest": "<private ownership state SHA-256>"
  },
  "schemaVersion": 4
}
```

The target digest is SHA-256 of `JSON.stringify(target)` in the ten-key insertion
order shown. `databaseTarget()` in
`scripts/release-evidence/contracts.ts` validates exact keys and reconstructs that
order; `sha256()` computes the digest. The provider can reuse these exports from
its exact reviewed consumer checkout. JSON field ordering in a received report
does not change the canonical hash.

Release requires the target source to equal the release source, and its pooled
host/database to equal public runtime inputs with `PGUSER=life_runtime`. The
producer binds current inventory, exact private ownership state and original
infrastructure apply. This verifies current schema/grants at migrations 1-4;
it **does not authenticate a chain of earlier bootstrap/LOGIN/migration runs**,
prove vault password equivalence, or inspect live Neon state at release time.

## Provider producer contract

Canonical repository/branch: `wintermuted/player-character` / `main`.
Workflow: `.github/workflows/hosted-enrollment.yml`.
Artifact: `hosted-provider-evidence`, containing only `evidence.json`.

The exact envelope keys are `version:1`, `kind:"provider"`, `repository`,
`workflow`, `sourceSha`, `runId` (string), `runAttempt:1`,
`operation:"verify-enrollment"`, `consumerSourceSha`, `consumerTargetSha256`,
`issuer`, `origin`, `clientId`, `paths`, `deletionCron`,
`providerDeploymentRunId` (string), `isolation` and `attestations`.

Repository/workflow/source/run fields must match authenticated provider metadata.
The consumer source/target must match the database evidence and approved release.
Issuer/origin/client ID must match exact consumer public inputs. `paths` contains
only `callback`, `logout`, `backchannel`, `cleanup`, with the absolute consumer
URLs ending `/callback`, `/logged-out`, `/backchannel`, `/api/account-cleanup`.
`deletionCron` is exactly `0 * * * *`.

`isolation` contains only `ownProjectQueries:true` and
`foreignAuthenticationRejected:true`. The protected **provider-controlled** job
must run the reviewed consumer `verify-hosted-projects.ts` with both restricted
runtime credentials temporarily. Each own-project query must succeed and both
foreign connections must fail specifically with PostgreSQL authentication
rejection (`28P01`/`28000`). Missing credentials/databases, network, TLS and generic
connection errors are failures, never isolation proof. Provider credentials never
enter the consumer workflow. A checkbox-only provider report is not this contract.

`attestations` contains only `credentialIsolationVerified`,
`lifecycleMigrationAndGrantsVerified`, `credentialHandoffVerified`, all `true`.
These remain **explicit owner statements**, even when a producer also automates
some checks; the consumer does not claim independent access to vault custody or
all provider privileges.

The referenced deployment must be a successful first-attempt manual `main` run
of `.github/workflows/hosted-preparation.yml` at the same provider SHA. The
consumer separately requires its `deploy` job and
`Build and deploy the approved release` step to have succeeded; a checks-only
or skipped deploy is insufficient. The deployment itself may be older than six
hours, but the enrollment/isolation observation cannot. The provider producer
owns authoritative active-config/scheduler/credential-equivalence checks and its
deployment receipt contract; historical deployment success alone is insufficient.

## Remaining operator and acceptance gates

The owner must still confirm scoped vault custody, actual runtime credentials
match the verified database/client/cleanup configuration, no secret was copied
across trust boundaries, storage-key continuity, current quota/budget, actual
environment branch/reviewer/bypass policy and absence of out-of-band changes
after observation. The gate reads environment protection metadata and reports
whether a reviewer rule exists; it does not assert policy adequacy or require an
unavailable independent reviewer.

Keep the evidence window quiet: do not dispatch database/enrollment/provider
release work or change credentials/configuration while preparing a consumer
release. GitHub metadata is an observation, not an atomic cross-provider lock.
Stop if any state is uncertain.

Post-release scoped browser acceptance is separate, not a circular first-release
prerequisite. Neither this gate nor a `passed-scoped` acceptance artifact proves
full stage F: issuer/subject fixture mapping, backchannel replay, atomic purge/
ack/retry/stale-admission behavior, scheduler execution, suspension/replacement,
idle/budget and recovery observations remain explicitly pending until their
approved authoritative tests pass. Anonymous HTTPS verification is not
authenticated acceptance. Preserve actual Worker/image/config identities for
recovery; never auto-rollback schema or rerun an uncertain deployment.
