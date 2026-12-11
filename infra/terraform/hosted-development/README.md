# Dedicated consumer infrastructure

The user selected a **new, dedicated Neon Free project** for Game of Life.
Terraform, not manual UI project creation, establishes its ownership.
The [plan run](https://github.com/wintermuted/game-of-life/actions/runs/48667315492)
and [user-dispatched infrastructure operation](https://github.com/wintermuted/game-of-life/actions/runs/48668614536)
succeeded at `d45fd82ae3fbe1215fa09ef35d19dfd8cd52e35c`.
Reconcile authoritative resource identifiers and operation outputs before further
mutations. Do not create a duplicate in the Neon UI or rerun creation.
Source review is **not permission to dispatch another operation**.

The [canonical end-to-end rollout plan](../../../docs/plans/hosted-development-rollout.md)
and [companion ADRs](../../../docs/adr/README.md) distinguish infrastructure from
hosted database CI source, missing provider enrollment CI, runtime configuration, deployment and
authenticated acceptance. All repeatable operations belong in CI; manual
operator responsibilities are vault custody, scoped secret entry, evidence
review and explicit approval. This module does not bootstrap SQL or release
the application.

This supersedes PR #133's shared-project database design. The old
`neon_database.consumer` must not exist in deployed state. Before any live
plan, inspect the separate consumer state: if it contains that resource or any
unexpected live database, stop for a reviewed transition. Do not remove it
from state, destroy it, move it across projects or import shared resources to
make the new plan pass.

## Ownership and defaults

Terraform owns only `neon_project.consumer`:

- Project `game-of-life-hosted-dev` in the explicitly selected existing
  organization, Oregon (`aws-us-west-2`), PostgreSQL 17.
- Its initial `hosted-development` branch, `game_of_life` database,
  administrative `life_bootstrap` role and primary compute are nested under
  that project resource, not separate duplicate Terraform resources.
- Fixed 0.25-CU minimum/maximum, six-hour restore history, `prevent_destroy`
  and default-false provisioning/organization-Free-capacity attestations.
- Scaling limits are **project-level defaults**, applied in the project
  creation request. Leave the entire `primary_compute` configuration absent:
  the pinned provider passes raw nested configuration to its endpoint updater
  after project creation, where an unset computed `branch_id` can become an
  empty-string PATCH. Omitting the nested block skips that unsafe path while
  retaining computed endpoint/host outputs. Mock assertions check defaults
  and block omission, not live API behavior.
- No custom endpoint suspension interval. The Free plan must retain its
  **300-second default**. The pinned project provider has a project-level zero
  _plan-default sentinel_; the entire `primary_compute` configuration is omitted
  so the endpoint updater is not called. Never set an explicit endpoint
  zero, `-1`, or custom 300-second interval to work around a Free-plan 412.
  Mock plans cannot prove actual suspension: the operator must inspect the
  resulting API/UI compute configuration and verify idle suspension before
  enabling traffic.

The existing Player Character project `late-sky-16729029`, branch
`br-shy-wind-bfz4jglu`, compute, database, roles and state are **not referenced
by any managed resource or data source**. No adoption, import, grant change or
ownership of those resources is allowed. Independent projects have distinct
endpoints, roles, compute, quotas and restore histories, not just database names.
This intentionally adds a consumer project/compute within confirmed Free
organization capacity; it does not upgrade the organization or subscription.

Wrangler remains the sole owner of the selected Cloudflare Worker
`game-of-life-development`, DO and container image release. The account remains
`a309a3b40a4ea0e79eb00215b827da37` and app origin remains
`https://game-of-life-development.wintermuted.workers.dev`.
No Cloudflare resource or subscription is managed by this Terraform module.

## Bootstrap credentials and least privilege

Pinned provider `neondatabase/neon` `0.19.0-beta.5` matches the provider
application's tracked pattern/checksums. Its project resource creates an
administrative bootstrap role; **that role is privileged and never the BFF
runtime or migrator**. Do not use a `neon_role` runtime resource.

Provider source `provider/resource_project.go` at `v0.19.0-beta.5` has no password
attribute in its state model/schema. `Create` receives Neon-generated bootstrap
credentials in the API response but persists project/branch/endpoint/database
metadata, not the response's roles/passwords. There is no password lookup,
secret output, provisioner or SQL provider in this module.
`store_password` is Neon's server-side password-storage preference, not a
Terraform password field; it remains at the proven provider default.

This avoids a mandatory bootstrap password in Terraform state, **not all secret
exposure risk**: API/provider debug logs can expose the creation response.
Keep `TF_LOG`, `TF_LOG_PROVIDER`, HTTP tracing and debug dumps off. Treat state,
saved plans and operator logs as protected regardless. After approved creation,
use a separately approved Neon operator credential retrieval/reset to place
`life_bootstrap`'s password directly in the operator vault. If it cannot be
recovered, stop; never reconstruct it from logs or reuse identity credentials.
Do not reset an existing role without explicit authorization.

Separate approved SQL creates fresh NOLOGIN `life_migrator` and `life_runtime`
without elevated memberships, grants only local privileges and later enables
LOGIN with independent passwords through the operator/vault. These passwords
and bootstrap credentials are not Terraform inputs or GitHub runtime variables.

## Separate locked state and recovery

The dedicated `game-of-life-terraform-state` R2 bucket is a backend reference
only. Before the first plan, create it in the approved Cloudflare account with
public access disabled, then issue Object Read & Write S3 credentials scoped
only to this bucket. Update `hosted-infrastructure` environment secrets
`AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` and the local `life-r2` profile
with that matching pair. This Neon module does not create or manage the backend
bucket; it must exist before Terraform initialization.
The fixed separate key is
`game-of-life/hosted-development/terraform.tfstate`; its lock object is
`game-of-life/hosted-development/terraform.tfstate.tflock`. Never point at
`player-character/hosted-development/terraform.tfstate` or copy that state.

Use the tracked R2 backend example only after the owner confirms the dedicated
bucket and recovery access. The S3 backend uses TLS, R2 encryption at rest and
native conditional locking (`use_lockfile=true`, Terraform >=1.11).
There is no claim of bucket versioning or independent physical encryption keys.
Confirm actual lock compatibility before the first approved mutation; never
use `-lock=false` or clear an active lock.

Separate bucket-scoped S3 credentials need state object read/write, lock object
read/write/delete and required bucket listing. Do not grant these credentials
access to `player-character-terraform-state`; Player Character's bucket,
credentials and state remain untouched.
Keep real backend/tfvars/env files, `.terraform/`, plans, state and crash logs
ignored. Never attach these artifacts to PRs or send credentials through chat.

The prior plan attempts stopped at the initial R2 read, before provisioning.
Do not copy Player Character state or use `-migrate-state` for this new backend.
If any successful consumer plan/apply or consumer state is discovered in the
old bucket, stop and separately review its ownership and a locked state migration
before proceeding; never treat changing the bucket as permission to recreate resources.

Before each apply, save `terraform state pull` to a new encrypted,
access-restricted off-checkout backup (except genuinely new empty state).
Preserve lineage/serial, backend key, lockfile, source and reviewed plan/apply
receipt. State is not a database backup.
For recovery, stop all consumer applies, verify the key and serial/lineage,
and restore only under an exclusive lock with explicit operator approval.
Never force stale state or recreate an existing project blindly. Lost-state
recovery may import **only the actual dedicated consumer project ID** into
`neon_project.consumer` after checking ownership; never import the identity
project. Removing `prevent_destroy` or the resource from source is not recovery.

## Protected inputs

| Input                                        | Destination and purpose                                                                                           |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `NEON_API_KEY`                               | Protected operator environment; **organization-scoped** for project creation, narrowed afterwards where supported |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Protected operator environment; existing R2 state/lock access                                                     |
| `neon_org_id`                                | Private tfvars; actual existing organization ID                                                                   |
| `provisioning_approved`                      | Private tfvars, default false; reviewed dedicated-project plan approval                                           |
| `free_quota_verified`                        | Private tfvars, default false; freshly verified organization capacity for another Free project                    |

Terraform has no database password inputs or `CLOUDFLARE_API_TOKEN`.
Nonsecret outputs identify the **new** project, branch, direct/pooled endpoints
and bootstrap role, not a complete approved runtime configuration.
Runtime GitHub credentials remain in the protected `hosted-development`
environment per [the hosted runbook](../../../packages/server/docs/hosted-development.md).

## Manual CI plan, review and separately approved apply

The **Reviewed consumer infrastructure** workflow
(`.github/workflows/hosted-infrastructure.yml`) is `workflow_dispatch` only.
It never starts from a pull request, push, schedule, another workflow or a plan
completion. Plan is the default selection, but both operations require explicit
confirmation and default-false attestations. No automatic apply or agent-issued
apply dispatch is part of this preparation.

Use the existing **hosted-infrastructure** GitHub environment:

| Kind     | Exact configured name           | Purpose                                                              |
| -------- | ------------------------------- | -------------------------------------------------------------------- |
| Secret   | `NEON_API_KEY`                  | Organization-scoped project-creation access                          |
| Secret   | `AWS_ACCESS_KEY_ID`             | Existing private R2 bucket S3 access                                 |
| Secret   | `AWS_SECRET_ACCESS_KEY`         | Matching R2 S3 secret                                                |
| Variable | `NEON_ORG_ID`                   | Approved existing organization ID                                    |
| Variable | `TERRAFORM_RECOVERY_PUBLIC_KEY` | RSA public PEM for emergency state encryption; required before apply |

No `HOSTED_RUNTIME_SECRETS`, Cloudflare deploy token, SQL password or private
recovery key is needed in CI. The recovery **public** key is an additional
nonsecret apply prerequisite; its private key stays off CI. Credential validity is not
validated by reading values. The workflow token has only contents/actions/
deployments read permissions, with implicit metadata read. It never writes
GitHub environment settings, secrets, PRs or approval records.

Read-only inspection on 2026-12-09 found **no environment protection rules**,
no deployment branch policy, and admin bypass enabled. Therefore independent
reviewer approval is **not enforced**. The enforceable gate here is a separate
manual apply dispatched by a GitHub **User** with current repository write
permission, naming the exact reviewed plan. It can be the sole owner.
Required reviewers, self-review prevention, restricted deployment branches and
disabling bypass are recommended where supported, not silently imposed or
changed by this source. Workflow/helper checks independently enforce canonical
repository, master, immutable source/workflow SHA and first attempts.

After review, merge and separate authorization to run a plan:

1. In GitHub Actions select **Reviewed consumer infrastructure**, branch
   **master**, operation **plan**. Set `source_sha` to the full reviewed current
   master commit; type `PLAN` in `confirmation`. Check `free_quota_verified`
   only after confirming current organization Free capacity, no duplicate
   project and no paid upgrade; check `state_recovery_verified` only after
   confirming the dedicated private bucket, native conditional locking and
   independent recovery/operator access. Leave both apply-only inputs empty.
2. The runner pins Terraform 1.14.0, checks out that SHA without saved Git
   credentials and uses the committed provider lockfile read-only. Plan/apply
   inputs use a private typed JSON variable file: Terraform 1.14 preserves
   primitive command-line `-var` values as strings in saved-plan JSON, whereas
   the approval guards require actual booleans. The private file is cleaned
   with the operation directory and is never published.
   Plan/apply
   share one non-cancelling concurrency group and the backend's remote lock.
   The backend/key/workspace are fixed; no state migration/import/destroy,
   alternate workspaces or lock disabling is supported.
3. Planning may initialize an empty backend state and temporarily creates its
   lock; it does not create Neon resources. Only absent/empty state and an exact
   **single new `neon_project.consumer` creation** pass. Existing deployed
   resources, drift, updates/replacements/deletes, imports, additional modules/
   actions/provisioners, unknown checks and nested endpoint configuration
   refuse the workflow. This intentionally supports initial creation only.
4. Open the successful plan run's summary on GitHub, not an external manifest
   or artifact supplied in chat. Review its allowlisted creation diff against
   the immutable source/lockfile, including organization, Oregon PG17,
   initial branch/database/admin, fixed 0.25 CU, restore history and plan-default
   suspension. Record its full source SHA, run ID and **saved-plan SHA-256**.
   The complete raw plan is sensitive; never print/download it into ordinary
   GitHub artifacts to review it.
5. **Stop for explicit reviewed-plan apply approval.** If the user approves that
   exact plan, they dispatch a **new run**, on current master, operation
   **apply**; supply the same `source_sha`, originating `plan_run_id`, exact
   `plan_sha256` copied from its GitHub summary, type `APPLY`, and freshly
   re-attest the two checkboxes. Plan attempt is fixed to 1. A rerun is refused:
   after a partial/ambiguous failure, investigate instead of retrying.
6. Apply verifies the originating canonical GitHub workflow run was a successful
   manual master run at that source, first attempt and less than six hours old.
   It downloads only that run's private saved plan and manifest, checks the
   user-approved byte digest, source/lockfile fingerprint, organization and
   original state's exact digest/lineage/serial, rechecks the allowed plan and
   current master, then applies **that saved plan**, not a fresh plan. Terraform
   also rejects stale saved state under its remote lock. A new master commit,
   changed state, expired/missing/tampered plan, changed organization
   or any failed provenance check requires a fresh plan and review.

### Sensitive plan storage and recovery

Raw plans, state and provider stdout/stderr are never logged or published as
plaintext GitHub artifacts. Only the encrypted emergency state envelope described
below may become an artifact. CLI output is captured privately; failures expose only the
phase/refusal, not raw diagnostics, tokens, API responses or generated passwords.
R2 failures additionally expose allowlisted AWS error codes and fixed corrective
hints, never the original stderr, request headers, credential values or object
contents. A generic `400` suggests checking the R2 S3 credential pair and endpoint,
but does not prove which is wrong. `AccessDenied` identifies authorization failure;
`SignatureDoesNotMatch` points to signing/secret/endpoint configuration.
Unknown errors remain redacted. Do not use AWS `--debug` in CI to bypass this boundary.
If the saved-plan defaults guard refuses a plan, it lists only fixed mismatched
field names (including missing/unknown fields), never supplied values or raw plan
JSON. Use those names to compare the tracked configuration and pinned provider
schema before changing anything. All exact-value and ownership checks still apply;
do not bypass the guard or print a rejected plan into workflow logs.
Do not enable `TF_LOG`, HTTP/provider tracing or ambient Terraform overrides;
the helper rejects logging/CLI/variable/workspace overrides. Inspect failed
operations through an approved protected operator path, never by dumping the
captured state or rerunning apply automatically.

Transfer uses the **dedicated private `game-of-life-terraform-state` R2 bucket**, over verified HTTPS with R2
encryption at rest, under
`game-of-life/hosted-development/ci/run-<id>-attempt-1/`.
The runner does not create the bucket or modify policies or shared state. Objects are
write-once using conditional PUT. The plan run stores `consumer.tfplan`,
`manifest.json`, and before/planned-state recovery copies. Apply stores a
before-state copy and an after-state copy even after a Terraform apply failure,
if remote state exists. If remote persistence failed, Terraform's **local
`errored.tfstate` takes precedence**: upload it to that run's private R2
`errored.tfstate` key before attempting to read/back up potentially stale remote
state or deleting local files. Missing state is accepted only on explicit `NoSuchKey`;
permission/network failures are never treated as a fresh deployment.

Normal R2 plan/state copies have **no claim of client-side encryption, independent backup storage or
R2 object versioning**. Bucket-scoped credentials can access all consumer
objects in this dedicated bucket; keep them protected. Private/public
bucket configuration and off-machine recovery must be verified before running.
The additional copies are off-runner recovery, not a separate disaster-recovery
domain. Preserve an independently protected backup/recovery arrangement before
attesting recovery.

Artifact integrity/provenance is anchored to the digest the user copied from
the canonical successful GitHub run summary, its authenticated GitHub
run/workflow/source/attempt metadata, immutable run-prefix objects and the
recomputed saved-plan/source hashes. A mutable R2 manifest **alone** is not
trusted authorization. Someone holding bucket credentials cannot replace the
approved plan without breaking its user-supplied digest.
Restrict access to the full prefix, including partial/failed-run objects;
retain encrypted recovery copies under the operator's approved policy.
The workflow does not delete backups or change bucket retention, and does not
infer safe recovery from a missing state file. Stop for ownership/state review
if a project already exists without its recorded state.
Private plan/recovery retention consumes existing R2 storage/requests; include
that usage in the combined budget, without assuming free capacity or a hard cap.

### Emergency latest-state fallback and offline recovery

Before any apply, generate an operator-held RSA key pair **on an encrypted,
access-restricted offline/operator machine**, not in this workflow. Use RSA
3072 or stronger (the code rejects keys below 2048), retain the private PEM in
the operator vault with its recovery backup, and copy **only** the full public
PEM into repository Settings > Environments > `hosted-infrastructure` >
Variables > `TERRAFORM_RECOVERY_PUBLIC_KEY`. Never paste a private key into
GitHub, chat, source or a workflow secret. Apply validates a public-only RSA
key before invoking Terraform.

Single-line operator command shapes, executed only on that protected machine:

```powershell
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out life-recovery-private.pem
```

```powershell
openssl pkey -in life-recovery-private.pem -pubout -out life-recovery-public.pem
```

Verify you can recover/decrypt with the backed-up private key before attesting
recovery. Retain the matching old private key until all older recovery artifacts
have been recovered or expired. Public-key rotation must not discard that access.

If latest local `errored.tfstate` cannot be transferred to private R2, the
runner encrypts it with a fresh random AES-256-GCM key and 96-bit nonce, wraps
that key with **RSA-OAEP-SHA256**, and authenticates envelope metadata (version,
algorithms, public-key fingerprint, source SHA, run ID/attempt and filename)
as GCM associated data. No state/key material is printed. The workflow uploads
**only** the exact `.encrypted.json` file as
`consumer-state-recovery-<run-id>-attempt-1`, retained for **seven days**, on
failure. Plans, plaintext state, `.terraform/` and private keys are never
artifact paths. Download and preserve the encrypted artifact promptly.

Local latest-state files stay in the private runner directory until the R2
transfer or ciphertext artifact upload reports success. Only then is cleanup
allowed. If fallback staging or artifact upload also fails, the workflow reports
a critical failure and deliberately retains the private local directory, but a
GitHub-hosted runner is disposable: **dual-storage failure, abrupt termination
or cancellation can still lose the only current copy**. This is not guaranteed
disaster recovery. Stop all applies, investigate the existing Neon project and
recover recorded ownership through the operator; never rerun creation blindly.

On the protected offline machine, authenticate/download the artifact from the
failed canonical GitHub run; compare its source/run/fingerprint metadata with
the approved operation. Extract only its encrypted JSON. Decrypt into a **new**
private file using the tracked helper (Node 22+, no packages required):

```powershell
node infra\terraform\hosted-development\ci\recover.mjs life-recovery-123-attempt-1.encrypted.json life-recovery-private.pem recovered-consumer.tfstate
```

The helper verifies envelope metadata and authenticated ciphertext, refuses to
overwrite an existing output and never prints state/private-key contents.
Keep recovered state off Git and ordinary artifacts. Stop other operations,
compare lineage/serial/resource ownership with existing remote state and the
actual consumer project, then separately approve a locked operator state
restoration. This helper never pushes state or applies Terraform. A successful
decryption is not permission to rerun provisioning.

## Operator order

The combined $10/month target and container alert are not a hard cap. No paid
Neon/Cloudflare upgrade is authorized. Check organization Free-project capacity,
independent compute quotas and total expected usage freshly; a new project is
not proof that an organization limit or billing constraint cannot be exceeded.
Hourly provider cleanup is a separate provider release, not changed here.
Warn before likely exceedance.

For the already recorded successful apply, start with the separately dispatched
[read-only database preflight](../../../packages/server/docs/hosted-database.md),
not steps 1-5 again. It reconciles the original apply snapshot, current state
and live Neon metadata without SQL or password lookup.

1. Verify state is new/empty and no manual duplicate project exists. Confirm
   the organization ID, Free capacity, R2 access/locking/recovery and operator.
2. CI checks formatting, backend-disabled readonly-lock provider init,
   validation and mocked Terraform plans without cloud credentials or APIs.
   It also tests SQL and real cross-cluster authentication on disposable CI
   PostgreSQL. Automatic CI never live-plans/applies, retrieves credentials or
   deploys. The separate manual workflow requires the approvals described above.
3. Prefer the separate manual CI plan/review/apply path above. For separately
   authorized operator-terminal recovery, copy examples to ignored private files
   and initialize the explicit existing backend/key. Never migrate provider or
   unrelated local state into this backend.
4. With separate approval, set both attestations true and produce a protected
   saved plan. Review exact source/checksum and require only
   `+ neon_project.consumer`, with the nested defaults above. Stop for any
   destroy, replacement, old database removal, import or identity/shared change.
   Applying this saved plan requires separate approval.
5. Apply under lock; record actual project/branch/endpoints and verify Free
   tier, 0.25 CU and real default 300-second suspension. Do not claim mock
   results prove runtime/billing configuration.
6. Newly created database defaults include PUBLIC CONNECT. Keep it empty,
   unexposed and application credentials unissued until SQL bootstrap.
   Securely recover the new `life_bootstrap` credential into the vault, never
   output/state/source. Enter it only into the separately approved
   `hosted-database` environment, never runtime inputs.
7. Review the database preflight target digest and dispatch the separate
   database CI `bootstrap` stage. It runs `bootstrap-hosted.sql` and
   `verify-hosted-isolation.sql` atomically with `consumer_db=game_of_life`.
   It proves local role/ACL restrictions and absence of identity
   resources, not cross-project connectivity. It does not query nonexistent
   identity roles/databases as if both projects shared one cluster.
8. Vault-generate independent role passwords and enter the scoped CI secrets.
   Separately dispatch `initialize-login`, then `migrate`, then read-only
   `verify`, binding the reviewed source/digest and actual approval each time.
   Migration uses the direct TLS endpoint as `life_migrator`; no Terraform
   provisioner, automatic password rotation or startup SQL.
9. A provider-controlled coordinated CI job temporarily receives `CONSUMER_PGHOST` /
   `CONSUMER_PGPASSWORD` and `IDENTITY_PGHOST` / `IDENTITY_PGPASSWORD` to
   `packages/server/scripts/verify-hosted-projects.ts`. These are distinct
   **direct** endpoints and existing runtime passwords only, not admin or
   migration credentials. The read-only probe first proves each runtime can
   query its own project, then requires authentication rejection in both
   foreign directions. Network/DNS/TLS/database-missing errors never count as
   successful isolation. It forces verified TLS/channel binding and logs no
   passwords or connection strings. Clear the temporary identity credential
   afterwards; never persist it in consumer release/Worker configuration.
   This provider-owned job/handoff remains a separate implementation gate.
10. Check runtime DDL denial/migration 4, recoverable storage/role secrets,
    provider enrollment/lifecycle rollout and the protected manual release
    inputs. Replace old shared endpoint values with actual new project hosts.
    Terraform approval never bypasses release attestations or authorizes deploy.

Protected PowerShell command shapes (not executed by this source update):

```powershell
terraform -chdir=infra\terraform\hosted-development init -backend-config=r2.backend.hcl -input=false -lockfile=readonly
```

```powershell
terraform -chdir=infra\terraform\hosted-development plan -var-file=hosted.tfvars.json -out=consumer.tfplan -lock-timeout=60s
```

```powershell
terraform -chdir=infra\terraform\hosted-development apply -lock-timeout=60s consumer.tfplan
```

```powershell
node --import tsx packages\server\scripts\verify-hosted-projects.ts
```
