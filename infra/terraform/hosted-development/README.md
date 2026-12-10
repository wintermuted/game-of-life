# Dedicated consumer infrastructure

Source only: the user selected a **new, dedicated Neon Free project** for Game
of Life. Terraform, not manual UI project creation, establishes its ownership.
No live plan, apply, project, credential, SQL or deployment was authorized or
performed for this source update. Do not create a duplicate in the Neon UI.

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

The existing operator-approved R2 bucket is a backend reference only. Do not
create or modify its encryption, retention, access policy or provider state.
The fixed separate key is
`game-of-life/hosted-development/terraform.tfstate`; its lock object is
`game-of-life/hosted-development/terraform.tfstate.tflock`. Never point at
`player-character/hosted-development/terraform.tfstate` or copy that state.

Use the tracked R2 backend example only after the owner confirms the existing
bucket and recovery access. The S3 backend uses TLS, R2 encryption at rest and
native conditional locking (`use_lockfile=true`, Terraform >=1.11).
There is no claim of bucket versioning or independent physical encryption keys.
Confirm actual lock compatibility before the first approved mutation; never
use `-lock=false` or clear an active lock.

Separate bucket-scoped S3 credentials need state object read/write, lock object
read/write/delete and required bucket listing. Prefer prefix restrictions where
supported; if R2 only permits bucket-wide tokens, acknowledge that they can also
access provider state and keep them operator-only.
Keep real backend/tfvars/env files, `.terraform/`, plans, state and crash logs
ignored. Never attach these artifacts to PRs or send credentials through chat.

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

## Operator order

The combined $10/month target and container alert are not a hard cap. No paid
Neon/Cloudflare upgrade is authorized. Check organization Free-project capacity,
independent compute quotas and total expected usage freshly; a new project is
not proof that an organization limit or billing constraint cannot be exceeded.
Hourly provider cleanup is a separate provider release, not changed here.
Warn before likely exceedance.

1. Verify state is new/empty and no manual duplicate project exists. Confirm
   the organization ID, Free capacity, R2 access/locking/recovery and operator.
2. CI checks formatting, backend-disabled readonly-lock provider init,
   validation and mocked Terraform plans without cloud credentials or APIs.
   It also tests SQL and real cross-cluster authentication on disposable CI
   PostgreSQL. CI never live-plans/applies, retrieves credentials or deploys.
3. Operator copies examples to ignored private files, supplies protected
   environment and initializes the explicit existing backend/key. Never migrate
   provider or unrelated local state into this backend.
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
   output/state/source. Connect to the **new direct endpoint** as this admin.
7. Run `packages/server/sql/bootstrap-hosted.sql` with
   `consumer_db=game_of_life`, then `verify-hosted-isolation.sql` with the same
   variable. It proves local role/ACL restrictions and absence of identity
   resources, not cross-project connectivity. It does not query nonexistent
   identity roles/databases as if both projects shared one cluster.
8. Initialize independent role passwords/LOGIN through the operator/vault.
   Run migrations 1-4 using new direct TLS endpoint,
   `MIGRATION_USER=life_migrator`, its separate password, hosted mode and
   `PG_TLS=require`; no Terraform provisioner.
9. An approved operator temporarily supplies `CONSUMER_PGHOST` /
   `CONSUMER_PGPASSWORD` and `IDENTITY_PGHOST` / `IDENTITY_PGPASSWORD` to
   `packages/server/scripts/verify-hosted-projects.ts`. These are distinct
   **direct** endpoints and existing runtime passwords only, not admin or
   migration credentials. The read-only probe first proves each runtime can
   query its own project, then requires authentication rejection in both
   foreign directions. Network/DNS/TLS/database-missing errors never count as
   successful isolation. It forces verified TLS/channel binding and logs no
   passwords or connection strings. Clear the temporary identity credential
   afterwards; never persist it in consumer CI/Worker configuration.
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
