# Architecture decision records

These records explain hosted-development decisions. They do not authorize live
operations or imply that a proposed mechanism is implemented.
The [rollout plan](../plans/hosted-development-rollout.md) owns sequencing,
evidence and remaining work; linked runbooks own actual operation contracts.

| Record                                                                                          | Status                                                                 |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [0001: Resource and trust boundaries](0001-hosted-development-resource-and-trust-boundaries.md) | Accepted existing architecture                                         |
| [0002: CI-only lifecycle and approvals](0002-ci-only-hosted-lifecycle-and-approval-gates.md)    | Accepted direction; database source added, hosted execution unverified |
| [0003: Credential custody and recovery](0003-hosted-credential-custody-and-recovery.md)         | Accepted custody model; provider issuance handoff proposed             |

For changes, distinguish an established decision from its implementation and
live evidence. Record alternatives and consequences; supersede a decision
explicitly rather than silently rewriting ownership or approval boundaries.
