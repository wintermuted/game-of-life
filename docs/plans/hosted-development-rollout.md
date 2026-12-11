# Hosted-development rollout

## Purpose and operating boundary

This is the canonical end-to-end rollout plan for the hosted Game of Life
consumer. It coordinates implementation and operator gates; it is not approval
to provision, reset credentials, write SQL, enroll clients or deploy.
Production, social login, paid plan upgrades and unrelated UI/game work are out
of scope. GitHub Pages remains an independent anonymous static demo.

All repeatable operations belong in CI. Operators generate/retrieve credentials
through their vault, enter scoped secrets, review evidence and explicitly approve
mutations. Local AWS, Terraform or database execution is not a rollout prerequisite.
No new external vault integration is assumed.

**Next gate:** review/validate the guarded database-lifecycle CI source, then
explicitly dispatch read-only inventory preflight after merge.
**Not ready for application deployment:** hosted schema, restricted LOGIN roles,
provider enrollment, runtime bindings and real hosted acceptance are unverified.
Do not rerun project creation to address these gaps.

## Evidence baseline

This snapshot records evidence available when the plan was written. Refresh
live facts before a mutation; a historical successful run is not blanket approval.

| Area                     | Evidence                                                                                                                           | What it does not prove                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Source                   | Reviewed master `d45fd82ae3fbe1215fa09ef35d19dfd8cd52e35c`                                                                         | Later source/config equivalence                                                  |
| Infrastructure plan      | [Plan run 48667315492](https://github.com/wintermuted/game-of-life/actions/runs/48667315492) succeeded                             | Project existence or application readiness                                       |
| Infrastructure operation | [User-dispatched run 48668614536](https://github.com/wintermuted/game-of-life/actions/runs/48668614536) succeeded at that revision | Independently inspected live identifiers, actual sleep, schema or runtime grants |
| R2                       | Plan/apply workflow completed against the dedicated backend                                                                        | Independent disaster recovery or hard storage/spending cap                       |
| Database code            | Bootstrap, isolation SQL and migrations 1-4 exist; disposable CI tests exist                                                       | Hosted execution or actual cross-project credential isolation                    |
| Release code             | Explicit manual release and anonymous HTTPS verification exist                                                                     | Authenticated consumer deployment or acceptance                                  |
| Deployment inputs        | `hosted-development` has the `CLOUDFLARE_API_TOKEN` secret name; no release variables observed                                     | Token validity; runtime configuration or secrets                                 |
| Environment policy       | No protection rules or deployment branch policy observed on `hosted-development`                                                   | Independent review or protected-branch enforcement                               |
| Provider                 | Issuer and integration contract are documented                                                                                     | Current lifecycle deployment, enrollment or hourly deletion schedule             |

Use the [hosted runbook](../../packages/server/docs/hosted-development.md) for
runtime details and the [Terraform runbook](../../infra/terraform/hosted-development/README.md)
for exact saved-plan/state/recovery contracts. Historical provider reports must
be reverified by its active owner, not inferred from merged source or archived files.

## Architecture and ownership

```mermaid
flowchart LR
  Browser -->|canonical HTTPS, same origin| Worker[Game of Life Worker]
  Worker -->|authenticated ingress| Container[Game of Life container / BFF]
  Container -->|restricted runtime, verified TLS| Neon[Dedicated consumer Neon project]
  Container -->|OAuth / lifecycle| Identity[Player Character identity issuer]
  Identity -->|backchannel logout / cleanup bearer| Worker
  CI[Explicitly approved CI jobs] -->|state and private plans| R2[Dedicated private consumer R2 bucket]
  CI -->|separate admin / migrator operations| Neon
```

| Owner                                                                   | Resources / boundary                                                                                                                                                       |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consumer Terraform                                                      | New `game-of-life-hosted-dev` Neon project, initial `hosted-development` branch, `game_of_life` database and `life_bootstrap` admin; project min/max 0.25 CU, Oregon, PG17 |
| Consumer backend bootstrap                                              | Operator-created `game-of-life-terraform-state`; state key `game-of-life/hosted-development/terraform.tfstate`, native `.tflock`; not managed by the Neon module           |
| Consumer database lifecycle CI (source added; hosted execution pending) | Fresh restricted roles, grants, separate LOGIN initialization, migrations and consumer-local database verification                                                         |
| Consumer release CI                                                     | Worker/native container at `https://game-of-life-development.wintermuted.workers.dev`; not SQL or Terraform                                                                |
| Provider repository/owner                                               | Identity deployment, client issuance, grant allowlists, cleanup registration, deletion scheduler and provider credentials                                                  |
| Operator                                                                | Vault custody, secret entry, evidence review and operation-specific approval                                                                                               |

Never import, modify or migrate Player Character's project or state. The provider
issuer is `https://player-character-hosted-development.wintermuted.workers.dev/api/auth`.
The consumer uses the approved Cloudflare account already pinned in source.
Changing account, origin, budget, resource ownership or paid-plan status requires
a separate decision. The combined $10/month target and container alert are not
hard spending caps. See [ADR index](../adr/README.md).

## Dependency gates and proposed implementation PRs

Statuses below describe capability, not a task execution history. Record actual
run/source/config evidence when gates complete; do not mark a gate passed merely
because its source or disposable tests passed.

### A. Reconcile provisioned inventory (source implemented; hosted run pending)

Consumer owner uses the [database CI preflight](../../packages/server/docs/hosted-database.md)
to reconcile the successful
infrastructure operation with authoritative state and Neon inventory. Report only
allowlisted nonsecret project/branch/database identifiers and direct/pooled hosts.
Verify operation was apply, exact target ownership, no duplicate consumer project,
Free quota/defaults and no unintended paid upgrade. Verify actual 300-second
idle suspension separately; the provider's timeout `0` is an omission/default
sentinel, not proof of actual sleep.

Stop on missing recorded ownership, unexpected resources or changed endpoints.
Do not initialize fresh state, recreate resources or reset passwords automatically.
Keep Terraform state/plan and provider responses protected.

### B. Consumer database lifecycle CI (source implemented; hosted runs pending)

The [manual master-only workflow](../../.github/workflows/hosted-database.yml)
now has source for these separate operations, with focused guards and
disposable PostgreSQL regressions. Review/CI and hosted execution are distinct:

- Bind immutable reviewed source, explicit target project/branch/direct host,
  database and operation; require current owner authorization and explicit
  confirmation before each mutation. Use non-cancelling serialization and
  database locks where appropriate. No pull-request secret access.
- Separate read-only preflight, one-time bootstrap, LOGIN initialization,
  repeatable migrations and verification. Do not combine them into application
  startup, Terraform apply or a release side effect.
- Reuse [bootstrap SQL](../../packages/server/sql/bootstrap-hosted.sql).
  It creates fresh NOLOGIN `life_migrator` and `life_runtime` and revokes PUBLIC
  privileges. Existing roles refuse adoption; detect partial setup and stop for
  a separately reviewed repair rather than rerunning or suppressing errors.
- Reuse [local isolation SQL](../../packages/server/sql/verify-hosted-isolation.sql)
  before enabling LOGIN. Verify role attributes, schema grants, runtime DDL
  denial, no identity roles/database and no inherited bootstrap privileges.
- Design/test a distinct LOGIN/password step using independently vault-generated
  passwords. Neither role receives superuser, CREATEDB, CREATEROLE or owner
  membership. Do not print SQL containing passwords or place them in process
  arguments/artifacts. The admin password is input only, never runtime output.
- Specify when fresh NOLOGIN roles become eligible for migration connections:
  local checks precede LOGIN; migrations connect as `life_migrator`; later
  verification proves table grants and readiness at schema version 4.
- Use [migration entry point](../../packages/server/src/migrate.ts) over a direct
  verified-TLS endpoint with channel binding and bounded timeouts. Preserve its
  transaction/advisory lock and migration ordering.
- Inject credentials only into their required steps, after dependency setup.
  Redact failures, clean private runner files and fail on interruption/uncertain
  completion. Rerunnable migrations must not imply rerunnable bootstrap/rotation.

Completion evidence: hosted target identifiers, source/run IDs, bootstrap and
LOGIN operation disposition, migration version, role/grant checks and confirmed
absence of privileged credentials in runtime configuration. No hosted database
stage has been run by this implementation task; disposable jobs are not a
substitute. The [operator contract](../../packages/server/docs/hosted-database.md)
defines exact scoped inputs and the preflight digest/approval handoff.
Successful `verify` alone publishes a one-day, allowlisted
`hosted-database-evidence` report binding schema version 4 to source/run/target.
Release must authenticate that report's workflow/run/artifact provenance and
freshness separately; it is not evidence of earlier SQL-run ordering or provider
readiness.

### C. Provider enrollment and lifecycle CI (provider-owned proposed PR)

Coordinate implementation in `wintermuted/player-character`; do not implement
provider mutations in this consumer repository. First verify active deployment,
required migrations/grants, administrator eligibility, activity/renewal support
and the approved hourly development deletion scheduler.

Enroll the actual confidential client against exactly these consumer paths:
`/callback`, `/logged-out`, `/backchannel`, `/api/account-cleanup`.
Preserve the exact issuer, v1 cleanup UUID/issuer/subject/requestedAt contract,
matching acknowledgment and dedicated bearer. No local-client or HTTP exception.

The existing documented provider operator flow writes issued credentials to a
protected output file. That alone is **not a CI handoff solution**. The provider
owner must select and implement an explicit workflow compatible with vault
custody (for example supported operator-supplied credentials, or protected
operator retrieval supported by the provider); prove it does not publish secrets
in logs/artifacts. Do not assume a console-issued client or regeneration is safe.
Do not automatically overwrite existing enrollment or rotate its secrets.

Completion evidence: provider revision/run, issued nonsecret client ID, exact
registered endpoints, allowed activity/renewal grants, scheduler configuration
and secure vault-to-consumer credential handoff. No provider auth/admin/migrator
or deletion-runner secrets enter consumer runtime or release CI.

### D. Cross-project gates and runtime configuration (proposed PR as needed)

Use a provider-controlled coordinated job for
[real isolation probe](../../packages/server/scripts/verify-hosted-projects.ts).
It needs both runtime credentials temporarily, proves own-project queries and
requires authentication rejection in both foreign directions. Network, TLS or
missing-database failures are not isolation success. Do not copy identity
credentials to consumer deployment secrets; agree a protected provider job and
nonsecret source/target-bound evidence handoff first.

Validate the input matrix below, identity contracts and actual schema readiness.
Replace checkbox-only migration/enrollment evidence with authenticated,
source/target-bound run references where practical; never equate a mutable
manifest or stale attestation with fresh approval. Document remaining operator
attestations honestly. Verify environment protections actually supported and
enabled; recommend reviewers and master restrictions without imposing an
unavailable independent-review requirement.

The prepared [release-evidence gate](../../packages/server/docs/hosted-release-evidence.md)
defines strict database/provider artifacts, canonical workflow authentication,
immutable source/target binding and explicit owner release approval. Its source
and focused tests are not hosted completion evidence: release stays blocked
until both canonical producers and their actual approved runs exist. Database
verify does not authenticate the complete earlier SQL chain, and provider
credential-custody/policy attestations remain explicitly owner statements.

### E. Explicit consumer release

Dispatch [existing release workflow](../../.github/workflows/server-identity.yml)
only after A-D pass and its spending/account approval reference is recorded.
Require explicit owner confirmation for that revision and target. Release uses
immutable source, pinned Wrangler, serialized deployment and a new config
revision for image/config/secret changes. Do not regenerate the storage key.
Release does not run database bootstrap, migration or Terraform.

The existing verifier checks anonymous HTML routes, HTTPS/cookies, private health
denial and anonymous session response. It is not authenticated acceptance.
Failure is a blocked release, not permission to relax ingress, TLS, CSRF or origin
guards. Capture nonsecret revision/image/config identity for recovery.

### F. Hosted acceptance and operational handoff (source-prepared; execution blocked)

The dedicated [acceptance workflow](../../.github/workflows/hosted-acceptance.yml)
and [fixture/evidence runbook](../../packages/server/docs/hosted-acceptance.md)
prepare an explicitly approved, isolated sign-in/private-board/logout scope.
No hosted fixtures or credentials are approved/supplied and no hosted acceptance
has run. Destructive acceptance is independently blocked until a safe,
authoritative subject-bound driver and separate approval exist. No real-user
account deletion or credential reset is a test side effect. Existing local
real-provider quotas/idle/rate/CSRF/origin and lifecycle suites stay unchanged.
The scoped report always marks full hosted acceptance incomplete; the gates
below still require their own hosted evidence.

| Gate               | Required hosted evidence                                                                                                            |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Identity/session   | Real sign-in, exact callbacks, activity/renewal and idle/absolute expiry; secure cookies and negative origin/CSRF cases             |
| Private boards     | Save/load/list, revisions/import receipts and issuer/subject isolation; persistence after approved container replacement/suspension |
| Logout             | Provider-confirmed logout, signed backchannel and replay/invalid-message rejection                                                  |
| Deletion           | Dedicated bearer, atomic purge, matching acknowledgment, retries, stale-admission/write fencing and hourly scheduler execution      |
| Storage isolation  | Actual local grants and bidirectional foreign-endpoint authentication denial                                                        |
| Idle/budget        | Real Neon suspension, container inactivity behavior and quota/usage observations; do not poll in a way that prevents sleep          |
| Retention/recovery | Restore window, 30-day pseudonymous pruning semantics, protected recovery custody and no claim of immediate backup deletion         |

Suspended containers do not run cleanup timers: existing pruning resumes on wake.
A stricter deletion or retention SLA requires a new decision. Test cadence must
not recreate the always-awake Neon quota problem.

## Protected input and custody matrix

Existing names below are source contracts; proposed names are deliberately
unassigned until their workflow design is reviewed. Do not create speculative
secrets or request all credentials at once.

| Destination / consumer            | Inputs                                                                                                                                                                                                    | Source / privilege / lifetime                                                                                                                                                                                  |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hosted-infrastructure` secrets   | `NEON_API_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`                                                                                                                                              | Organization-authorized Neon creation key; dedicated-bucket R2 S3 pair; Terraform steps only; narrow/rotate through explicit operator flow                                                                     |
| `hosted-infrastructure` variables | `NEON_ORG_ID`, `TERRAFORM_RECOVERY_PUBLIC_KEY`                                                                                                                                                            | Approved org identifier and public RSA PEM; private recovery key stays in operator vault                                                                                                                       |
| `hosted-database` CI inputs       | Fresh inventory target/digest; `HOSTED_DATABASE_APPROVAL_REFERENCE` variable; separate `HOSTED_DATABASE_ADMIN_PASSWORD`, `HOSTED_DATABASE_MIGRATION_PASSWORD`, `HOSTED_DATABASE_RUNTIME_PASSWORD` secrets | Operator retrieves `life_bootstrap` through approved Neon/vault flow; independently generates restricted-role passwords; only the selected stage receives required credentials; see database operator contract |
| Migrator process                  | `GAME_OF_LIFE_RUNTIME=hosted`, `PG_TLS=require`, `PGHOST`, `PGDATABASE`, `MIGRATION_USER=life_migrator`, `MIGRATION_PASSWORD`                                                                             | Direct endpoint; migrator owns its tables, never bootstrap membership; no runtime binding                                                                                                                      |
| `hosted-development` variables    | `HOSTED_APPROVAL_REFERENCE`, `HOSTED_INPUTS_JSON`                                                                                                                                                         | Actual recorded approval; exact public object below, validated by release helper                                                                                                                               |
| `hosted-development` secrets      | `CLOUDFLARE_API_TOKEN`, `HOSTED_RUNTIME_SECRETS`                                                                                                                                                          | Account-scoped deployment token and exact five-key runtime JSON below; release/preparation steps only                                                                                                          |
| Provider-owned CI/vault           | Provider admin/migration/auth/runner secrets and issued client/cleanup handoff                                                                                                                            | Separate repository custody; credentials never become ordinary artifacts or consumer runtime bindings                                                                                                          |
| Provider-controlled isolation job | `CONSUMER_PGHOST`, `CONSUMER_PGPASSWORD`, `IDENTITY_PGHOST`, `IDENTITY_PGPASSWORD`                                                                                                                        | Direct hosts and restricted runtime credentials only; short-lived step injection; no consumer release access to identity password                                                                              |
| Hosted acceptance job (proposed)  | Dedicated test identity and permitted destructive-fixture scope; names TBD                                                                                                                                | Least privilege, operator-approved deletion, no production accounts; masked and no authenticated browser artifacts containing credentials/tokens                                                               |

`HOSTED_INPUTS_JSON` is a variable, with exactly `{accountId, workerName, life}`.
The `life` object contains `GAME_OF_LIFE_ORIGIN`, `GAME_OF_LIFE_ISSUER`,
`GAME_OF_LIFE_CLIENT_ID`, `PGHOST` (pooled), `PGDATABASE` and `PGUSER=life_runtime`.
Use actual verified values; do not deploy placeholders.

`HOSTED_RUNTIME_SECRETS` is one JSON secret with exactly
`GAME_OF_LIFE_CLIENT_SECRET`, `GAME_OF_LIFE_STORAGE_SECRET`,
`GAME_OF_LIFE_EDGE_SECRET`, `GAME_OF_LIFE_CLEANUP_SECRET`, `PGPASSWORD`.
It is **not** the infrastructure credentials JSON. Infrastructure uses separate
named secrets. Storage/edge/cleanup are independent random secrets; cleanup must
match provider enrollment; storage remains stable across releases.

## Failure, rollback and approval rules

Separate explicit owner dispatch authorizes each mutation, bound to operation,
immutable source and exact target. Terraform additionally binds the reviewed
saved plan/digest and original state, with native locking and expiration.
No auto-apply, apply retry, startup DDL, implicit secret rotation or destructive
repair. Missing gates stop execution.

Partial bootstrap, uncertain enrollment or mismatched ownership requires
read-only reconciliation and a reviewed repair. Never hide it with IF NOT EXISTS,
role adoption, broad catches or successful-looking fallback.
Release rollback can select a known-good compatible image/config revision;
database changes require an explicit compatibility/forward-repair decision.
Do not automatically undo SQL, delete the project or rotate the session storage
key to restore service.

Private R2 plan/state backups share a storage failure domain. The encrypted
emergency artifact is ciphertext-only with bounded retention; private-key custody
and offline recovery stay operator-side. Dual-storage failure/runner termination
can lose the newest recovery copy. Do not promise guaranteed recovery or
automatically push recovered state. Follow the Terraform runbook.

## Operator completion checklist

1. Review/merge the missing CI implementation PRs; no live changes implied.
2. Verify existing project/state through CI; record authoritative targets.
3. Generate/retrieve only the next stage's credentials into the vault and enter
   the reviewed scoped CI secret names; never paste values into chat.
4. Approve/dispatch DB stages; review hosted schema/role evidence.
5. Coordinate provider CI enrollment/release and protected credential handoff.
6. Require real cross-project and source/target-bound readiness evidence.
7. Enter/validate consumer runtime inputs; explicitly approve the CI release.
8. Run approved hosted acceptance; document revision, retention, recovery,
   usage/quota observations and remaining limitations before declaring ready.
