# Consumer infrastructure ownership

Source only: no backend initialization against R2, live plan, apply, database,
role, credential or deployment was authorized or performed for this change.

This follows the provider application's tracked Terraform pattern at
`wintermuted/player-character@15299742c85d07bcbbee232764a0964832b93374`.
Terraform owns the consumer database; separately approved SQL owns restricted
database roles/grants and migrations. Wrangler owns the Worker/DO/container
configuration and image release. Do not manage a Worker or secret twice.

## Ownership boundary

| Item                                                       | Owner here                                                              |
| ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| Neon database `game_of_life`                               | Sole Terraform managed resource, with `prevent_destroy`                 |
| Project `late-sky-16729029`, branch `br-shy-wind-bfz4jglu` | Existing references only; no import, ownership or updates               |
| Existing Oregon 0.25-CU primary compute                    | Read-only project metadata and drift guard; never a new endpoint        |
| `identity` database, provider roles and tables             | Not owned, imported, migrated or changed                                |
| Existing `identity_bootstrap` administrative role          | Name reference as database owner; no password lookup or role management |
| Consumer `life_migrator`, `life_runtime`                   | Separate SQL-created NOLOGIN roles; never a privileged Neon API role    |
| Cloudflare account `a309a3b40a4ea0e79eb00215b827da37`      | Fixed reference only; no account, subscription or DNS changes           |
| Consumer Worker `game-of-life-development`, DO and image   | Existing guarded Wrangler release, not Terraform                        |
| Existing R2 state bucket and provider state                | Not owned, imported, created or configured                              |

Only `neondatabase/neon` is required, pinned to `0.19.0-beta.5` with the provider
application's exact published lock checksums. No unused Cloudflare provider is
needed for constant account/origin references. The database resource schema has
only project, branch, name, owner and ID: no password field. No `neon_role`,
password lookup, provisioner, SQL provider or connection-string output exists.
Avoiding those resources keeps application and migration passwords out of this
Terraform state. State and saved plans still require protected storage.

The administrative owner is intentionally **not** `life_runtime` or
`life_migrator`. Those roles do not exist until the later SQL bootstrap and must
not be created through the Neon role API, which can grant elevated memberships.
Administrative ownership does not permit the BFF to use its credentials.
The existing bootstrap owner may already have provider administration access;
its use is operator-only, not identity runtime/migration credential reuse.

## State and recovery

Use the existing operator-approved R2 bucket in `r2.backend.example.hcl` only
after its owner confirms access, retention and recovery. The separate key is
fixed in `versions.tf`:
`game-of-life/hosted-development/terraform.tfstate`. Its companion lock object
is `game-of-life/hosted-development/terraform.tfstate.tflock`.
Never point at, import from or migrate the provider's
`player-character/hosted-development/terraform.tfstate`.

The S3 backend uses TLS, R2 encryption at rest and native conditional S3 locking
(`use_lockfile=true`, Terraform >=1.11). This is separate logical state, not a
new bucket or a claim that the existing bucket has object versioning. The backend
configuration deliberately contains no credentials and never creates encryption,
retention or lifecycle settings on a shared bucket. Confirm locking works with
the owner's existing R2 service before the first approved mutation; never use
`-lock=false`. If the service rejects native locks, stop rather than fall back
to unlocked state.

Supply separate existing-bucket S3 access credentials through the protected
operator process as `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. Grant object
read/write for this state and read/write/delete for this lock, plus the required
bucket listing. Prefer prefix restrictions where the credential mechanism
supports them. If R2 only permits bucket-wide scoping, acknowledge that access
also covers provider state and keep it operator-only; do not imply isolation
that the token does not enforce. Never put these credentials in tfvars, backend
files, command arguments, release CI or chat.

Before each apply, save `terraform state pull` to a new access-restricted,
encrypted operator backup outside the checkout (skip only for a genuinely new
empty state); preserve lineage/serial, backend key, lockfile, source revision,
reviewed plan and apply receipt. State is not a database backup.
For recovery, stop all consumer applies, verify the backend/key and compare
state serial/lineage with the most recent protected backup. Restore only with
explicit operator approval and an exclusive lock; never force-push stale state,
clear an active lock, or copy provider state. With lost new-consumer state,
review an import of **only**
`late-sky-16729029/br-shy-wind-bfz4jglu/game_of_life` into
`neon_database.consumer`; never recreate blindly. Do not import anything if
another state already owns that database.

Keep local `.terraform/`, state, plans, crash logs, `terraform.env`,
`r2.backend.hcl` and real tfvars ignored. The tracked `*.example` files contain
only public identifiers and empty credential placeholders.

## Protected inputs

| Input                                        | Destination and purpose                                                                               |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `NEON_API_KEY`                               | Protected Terraform operator environment; least available scope for the existing project/database API |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Protected operator environment; existing R2 state/lock access only                                    |
| `provisioning_approved`                      | Private tfvars, default false; attests approval of this exact database plan                           |
| `free_quota_verified`                        | Private tfvars, default false; freshly checked Free-plan database/role/compute quota                  |
| Project/branch/owner names                   | Example tfvars; validations pin the existing references                                               |

No runtime, bootstrap or migrator passwords are Terraform inputs. No
`CLOUDFLARE_API_TOKEN` is needed for this Terraform module. Runtime release
credentials remain in the consumer's protected GitHub `hosted-development`
environment as documented in
[`packages/server/docs/hosted-development.md`](../../../packages/server/docs/hosted-development.md).
The module output is a **nonsecret database handoff**, not a complete approved
release JSON or proof of SQL isolation, enrollment or readiness.

## Reviewed provisioning and SQL order

The combined $10/month target is a planning target, not a hard cap. Reuse the
existing subscription and Neon Free project; no plan upgrade, new project,
branch or compute is permitted. A database shares compute, quota, suspension,
restore policy and failure domain with identity. Freshly inspect Free capacity,
all databases/roles and current provider deletion cadence before planning;
read-only endpoint metadata cannot prove billing tier or remaining CU-hours.
Warn before likely exceedance. A five-minute DB-touching cron can keep the
0.25-CU compute active (~180 CU-hours per 30 days), beyond 100 Free CU-hours.
The user requested hourly development cleanup; its provider change must land
and be verified separately. Do not silently change the scheduler here.

1. Owner confirms existing bucket/key access and an active protected operator,
   verifies Free quotas and checks that `game_of_life`, `life_runtime` and
   `life_migrator` are unclaimed. Confirm the existing administrative owner name;
   unexpected names need an explicit source/ownership review, not a new role.
2. With no cloud credentials, CI formats, initializes providers with
   `-backend=false -lockfile=readonly`, validates and runs mocked
   `terraform test` plans. Mocks make no cloud API calls. CI never live-plans,
   applies, runs SQL, issues secrets or deploys.
3. Operator copies the backend/tfvars examples to ignored private files,
   supplies the protected environment and initializes the explicit existing R2
   backend. On a new consumer state, do not accept a prompt to migrate provider
   or unrelated local state. Review the backend key before continuing.
4. Only after separate authorization, set both approval attestations true,
   produce a saved live plan and review its source/checksum. The only allowed
   managed change is `+ neon_database.consumer` with name `game_of_life` and
   existing project/branch/admin owner. No deletes, replacements, other imports,
   compute, role or subscription changes. Stop on any difference. Protect the
   saved plan like state; separately approve applying that exact plan.
5. Apply the reviewed plan under the remote lock; save the receipt and nonsecret
   endpoints. `prevent_destroy` blocks accidental removal/replacement while the
   resource remains configured, but is not protection against deleting source
   or out-of-band actions. Never disable it to get a plan through.
6. Newly API-created databases initially have PostgreSQL defaults, including
   PUBLIC CONNECT. Keep the new database empty, unexposed and all application
   credentials unissued until the immediately following SQL bootstrap. An
   interrupted handoff is not an isolated/ready database.
7. In a separate approved operator session, connect to that database's direct
   TLS endpoint with the existing administrative credential. Run
   `packages/server/sql/bootstrap-hosted.sql` with `consumer_db=game_of_life`.
   It checks the connected target before creating fresh NOLOGIN restricted
   roles, revokes PUBLIC CONNECT/schema access and grants only consumer access.
   Do not log or pass passwords in SQL source, shell arguments or history.
8. Run `verify-hosted-isolation.sql` with `consumer_db=game_of_life` and
   `identity_db=identity`. Identity's owner must already have revoked its PUBLIC
   CONNECT; this consumer must not change provider DB grants. Failure is a
   nonzero exit. Confirm runtime has no inherited/elevated memberships.
9. Through the approved operator/vault, initialize independent role passwords
   and enable LOGIN. Keep bootstrap credentials out of the app. Run migrations
   1-4 using direct TLS `MIGRATION_USER=life_migrator` and its own password;
   use existing hosted instructions, not a Terraform provisioner.
10. Prove real runtime connections work only against the consumer and fail
    against identity; prove provider runtime cannot connect to the consumer.
    Metadata tests alone do not prove endpoint/password isolation. Confirm
    runtime DDL denial and schema migration 4. Preserve recoverable role/storage
    keys off-machine through the approved secret store.
11. Complete provider registration/lifecycle rollout and populate the existing
    protected release inputs, using pooled host and `life_runtime`. Review the
    default-off manual release gates; Terraform approval is **not** permission
    to bypass the migration/isolation/enrollment attestation or deploy.

Protected PowerShell command shapes (operator approval required; not run by this
change):

```powershell
terraform -chdir=infra\terraform\hosted-development init -backend-config=r2.backend.hcl -input=false -lockfile=readonly
```

```powershell
terraform -chdir=infra\terraform\hosted-development plan -var-file=hosted.tfvars.json -out=consumer.tfplan -lock-timeout=60s
```

```powershell
terraform -chdir=infra\terraform\hosted-development apply -lock-timeout=60s consumer.tfplan
```

Never attach a state, private plan, database connection string or credential
file to a PR. The user must separately authorize any live command above.
