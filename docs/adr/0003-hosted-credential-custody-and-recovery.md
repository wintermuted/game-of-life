# 0003: Hosted credential custody and recovery

- Status: Accepted
- Date: 2026-12-10
- Supersedes: None
- Superseded by: None
- Status note: Accepted operator-vault custody and least-privilege model. Existing Terraform
  recovery encryption and guarded database credential-initialization source are
  implemented; hosted SQL execution is unverified. CI-compatible provider
  issuance/handoff remains proposed.

## Context

Creation credentials, PostgreSQL users, OAuth client credentials, runtime keys
and state recovery keys have different privileges and lifetimes. Terraform does
not intentionally retain the generated Neon admin password. Existing provider
issuance to a protected file is not by itself a safe CI distribution mechanism.
GitHub environment secret presence does not prove correct type or validity.

## Decision

Operators generate/retrieve credentials through their protected vault and enter
the reviewed scoped CI inputs. Do not introduce external vault automation by
assumption. CI never publishes newly generated credentials to logs, ordinary
artifacts, summaries or chat. Any provider issuance flow must resolve protected
custody explicitly before use, not improvise artifact delivery.

Separate bootstrap admin, migrator and runtime passwords. The admin is used
only for explicitly approved setup; migrations use the direct endpoint and
restricted migrator; runtime uses the pooled endpoint and restricted runtime.
Provider auth/admin/migrator/deletion-runner credentials never enter consumer
runtime or deployment jobs. A provider-controlled isolation job may inject both
restricted runtime credentials temporarily, with no transfer to consumer release.

Infrastructure uses separate named GitHub secrets, not a combined JSON binding.
Consumer deployment uses the exact existing public JSON and five-key runtime
JSON contracts. Keep storage, edge and cleanup secrets independent; cleanup
matches provider enrollment. Preserve the session storage key across releases;
rotation needs an explicit data/session migration decision.

Keep Terraform plans/state and captured provider diagnostics private. Expose
only allowlisted diagnostics and nonsecret evidence. Recovery uses the operator's
public RSA key for fresh AES-GCM/OAEP-SHA256 encrypted emergency state; only the
operator retains the private key and its backup. Apply validates the public key.
Never retrieve generated passwords from debug logs, Terraform state or archived
deployment workspaces.

## Alternatives considered

- Privileged admin in application secrets: rejected for blast radius and SQL
  ownership separation.
- Generated credentials in artifacts/job outputs: rejected for custody and
  disclosure risks, even when artifacts are called private.
- Automatic secret rotation each deployment: breaks durable session custody
  and can desynchronize provider cleanup/client registration.
- Unplanned third-party vault integration: requires an explicit design rather
  than being assumed as a rollout prerequisite.

## Consequences

Lost admin/issued credentials block the next stage until separately approved
retrieval/reset and handoff are available. They do not justify reusing identity
credentials, elevating runtime or recreating a project.
Private R2 copies are not an independent failure domain. Emergency ciphertext
artifact retention is bounded, and dual-storage failure or runner termination
may still lose latest state. Recovery/decryption does not authorize restoring or
applying state; validate ownership, lineage and serial first under a reviewed
locked procedure.
Neon restore history and suspended-container cleanup mean account deletion
cannot imply immediate backup erasure.

## Implementation and evidence

See the [input matrix](../plans/hosted-development-rollout.md#protected-input-and-custody-matrix),
[runtime contract](../../packages/server/docs/hosted-development.md#explicit-configuration)
and [state recovery contract](../../infra/terraform/hosted-development/README.md#emergency-latest-state-fallback-and-offline-recovery).
The [database operator contract](../../packages/server/docs/hosted-database.md)
now defines a separate database environment, independently vault-generated
passwords and one-time SCRAM LOGIN initialization. Other proposed input names
remain undecided until their workflows are reviewed; do not create speculative
secrets.
