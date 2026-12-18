# 0002: CI-only hosted lifecycle and approval gates

- Status: Accepted
- Date: 2026-12-10
- Supersedes: None
- Superseded by: None
- Status note: Accepted operating direction. Infrastructure plan/apply and consumer release
  paths exist. Guarded hosted database lifecycle source now exists, with hosted
  execution unverified. Coordinated enrollment and complete acceptance/evidence
  automation remain proposed.

## Context

Prior runbooks assumed operator SQL after infrastructure creation. That left a
gap between the desired CI-only rollout and the workflows actually available.
Repeatedly resolving only the next failure obscured the remaining deployment
dependencies and encouraged premature readiness claims.

## Decision

All repeatable infrastructure, SQL, enrollment, release and validation operations
run in reviewed CI workflows. Operators retain secret custody and perform explicit
approval/entry/review actions; local cloud/database execution is not required.

Separate read-only preflight, one-time bootstrap, LOGIN initialization,
repeatable migrations, provider enrollment, application release and acceptance.
Source readiness, configured inputs, provisioned resources, deployed revisions
and successful hosted behavior are distinct gates.
Only explicitly owner-dispatched mutations on the canonical reviewed source
and exact target may proceed. Terraform additionally binds exact saved-plan
bytes, origin run, source and original state under native remote locking.
Do not auto-apply, rerun uncertain creation, run startup migrations or silently
adopt existing roles/resources.

Serialize conflicting operations, require verified TLS, scope credentials to
specific steps and stop on unknown/failed ownership or prerequisite checks.
Passing disposable CI is necessary implementation evidence, not proof that hosted
credentials, cross-project isolation or real lifecycle behavior work.

Recommend environment reviewers and deployment-branch restrictions where
supported; record the actual policy. The sole owner's explicit separate dispatch
is valid approval: do not claim independent review when none exists or require
an unavailable independent reviewer. Workflow-side source/target checks remain
mandatory regardless of environment features.

## Alternatives considered

- Manual SQL/CLI runbook as the main path: conflicts with the confirmed CI-only
  operating model and weakens repeatability.
- Monolithic apply/bootstrap/enroll/deploy job: mixes credentials, approvals and
  failure recovery boundaries.
- Checkbox-only or stale evidence as proof: insufficient for target/source-bound
  readiness; document unavoidable attestations rather than inventing guarantees.
- Mandatory independent reviewer: not selected for the sole-owner setup.

## Consequences

Missing CI stages must be implemented and reviewed before requesting credentials
or mutations for those stages. Provider workflows remain in its repository with
explicit contracts and protected evidence handoff.
The canonical plan lists cohesive implementation PRs and completion evidence so
another successful infrastructure run cannot be mistaken for app readiness.
Partially completed operations require reconciliation and reviewed repair;
schema rollback is not an automatic release rollback.

## Implementation and evidence

The [rollout plan](../plans/hosted-development-rollout.md) defines the missing
work and operator gates. Existing
[infrastructure workflow](../../.github/workflows/hosted-infrastructure.yml)
and [release workflow](../../.github/workflows/server-identity.yml) are separate.
The [database workflow](../../.github/workflows/hosted-database.yml) adds
read-only inventory and separately approved bootstrap, LOGIN, migration and
verification stages; see its [operator contract](../../packages/server/docs/hosted-database.md).
Approval of this ADR is not approval to dispatch these workflows.
