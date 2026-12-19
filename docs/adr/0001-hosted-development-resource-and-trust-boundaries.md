# 0001: Hosted-development resource and trust boundaries

- Status: Accepted
- Date: 2026-12-10
- Supersedes: None
- Superseded by: None
- Status note: Accepted record of existing user-selected architecture. This records ownership
  and constraints, not new provisioning approval. Production is deferred.

## Context

Game of Life needs persistent private boards and first-party identity without
turning the static Pages demo into a backend. Reusing the identity project or
state bucket would blur ownership and allow bucket-wide credentials to reach
identity state. Separate state paths alone do not provide credential isolation.

## Decision

- Serve UI and BFF from the approved canonical HTTPS Cloudflare Worker origin,
  through the native Durable Object container API. Maintain authenticated ingress
  between Worker and container and strip caller-supplied proxy assertions.
- Use a dedicated consumer Neon Free project, initial database and restricted
  SQL-created migration/runtime identities. Privileged bootstrap ownership is
  never a runtime role. Terraform owns only consumer infrastructure.
- Use the dedicated private `game-of-life-terraform-state` R2 bucket, consumer
  key and native locking. Backend bootstrap is separate from the Neon module.
  Do not import/migrate Player Character resources or copy its state.
- Keep Player Character authoritative for issuer/client/lifecycle enrollment and
  scheduling. Preserve exact issuer/subject ownership, OAuth protections,
  signed backchannel and dedicated bearer cleanup.
- Preserve anonymous Pages/local harness behavior and keep hosted local-transport
  exceptions disabled. No implicit custom domain or paid-plan upgrade.
- Retain the combined $10/month planning target, Free compute constraints and
  actual idle-suspension verification. Alerts and inactivity settings are not
  hard spending caps.

## Alternatives considered

- Shared Neon project/database roles: rejected for consumer/provider ownership
  and admission separation.
- Shared R2 bucket with different keys: superseded by dedicated bucket selection;
  bucket-scoped credentials could access provider state.
- Static Pages as authenticated BFF: cannot provide the required server-side
  trust, session custody or PostgreSQL lifecycle.
- Unrelated hosting platform or implicit paid upgrade: not approved.

## Consequences

Independent resources improve least privilege and make deletion/recovery
ownership explicit. They also require explicit cross-project authentication
denial tests and coordinated provider/consumer readiness.
The state bucket must exist before backend initialization; the same module
cannot bootstrap its own unavailable backend.
Container/Neon suspension affects background timers and capacity; actual
behavior must be measured without continuous probes keeping compute awake.

## Implementation and evidence

See the [rollout plan](../plans/hosted-development-rollout.md),
[Terraform module/runbook](../../infra/terraform/hosted-development/README.md)
and [hosted runtime runbook](../../packages/server/docs/hosted-development.md).
Successful infrastructure CI does not establish hosted database, enrollment or
authenticated application readiness.
