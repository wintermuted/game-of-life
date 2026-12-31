# Architecture decision records

This repository records significant architecture decisions following the
[wintermuted ADR standard](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md).
Start new records from its
[template](https://github.com/wintermuted/corpo/blob/main/adr/template.md) and
add them to this index in the same pull request.

The standard is kept in a private repository. In short: each ADR is a file `docs/adr/NNNN-kebab-case-title.md`, numbered in order and never renumbered. It starts with the title `# NNNN: Title` and the metadata `Status` (`Proposed`, `Accepted`, `Superseded` or `Deprecated`), `Date`, `Supersedes`, `Superseded by` and an optional `Status note`, followed by the sections Context, Decision, Alternatives considered (optional) and Consequences. An accepted ADR isn't rewritten: a new ADR supersedes it.

These records explain hosted-development decisions. They do not authorize live
operations or imply that a proposed mechanism is implemented.
The [rollout plan](../plans/hosted-development-rollout.md) owns sequencing,
evidence and remaining work; linked runbooks own actual operation contracts.

| ADR                                                              | Title                                            | Status   | Status note                                                            |
| ---------------------------------------------------------------- | ------------------------------------------------ | -------- | ---------------------------------------------------------------------- |
| [0001](0001-hosted-development-resource-and-trust-boundaries.md) | Hosted-development resource and trust boundaries | Accepted | Accepted existing architecture                                         |
| [0002](0002-ci-only-hosted-lifecycle-and-approval-gates.md)      | CI-only hosted lifecycle and approval gates      | Accepted | Accepted direction; database source added, hosted execution unverified |
| [0003](0003-hosted-credential-custody-and-recovery.md)           | Hosted credential custody and recovery           | Accepted | Accepted custody model; provider issuance handoff proposed             |
| [0004](0004-record-architecture-decisions.md)                    | Record architecture decisions                    | Accepted |                                                                        |
| [0005](0005-shared-internationalization-package.md)              | Shared internationalization package              | Proposed |                                                                        |
| [0006](0006-move-pixel-art-builder-to-its-own-repository.md)     | Move the Pixel Art Builder to its own repository | Accepted |                                                                        |
| [0007](0007-use-the-shared-app-switcher-element.md)              | Use the shared app switcher element              | Proposed | Package not yet published                                              |

For changes, distinguish an established decision from its implementation and
live evidence. Record alternatives and consequences; supersede a decision
explicitly rather than silently rewriting ownership or approval boundaries.
