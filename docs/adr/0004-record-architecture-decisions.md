# 0004: Record architecture decisions

- Status: Accepted
- Date: 2026-12-18
- Supersedes: None
- Superseded by: None

## Context

This repository already records hosted-development decisions as ADRs 0001-0003
in `docs/adr/`, but with a local format: `ADR NNNN` titles, a prose `Status`
section and no dates. Other wintermuted repositories use different layouts, so
contributors and agents cannot rely on one location, format or status
vocabulary. The wintermuted ADR standard now defines a shared format, and
adopting it is tracked by
[issue #162](https://github.com/wintermuted/game-of-life/issues/162) (Wave 1 of
the rollout in [wintermuted/corpo#1](https://github.com/wintermuted/corpo/issues/1)).
Number 0001 is taken, so this adoption record uses the next free number.

## Decision

We will record significant architecture decisions in `docs/adr/` following the
[wintermuted ADR standard](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md),
starting new ADRs from its
[template](https://github.com/wintermuted/corpo/blob/main/adr/template.md).

We will conform ADRs 0001-0003 to the standard's title, metadata and section
order without changing the decisions they record. Their former status prose is
kept verbatim in an extra `Status note` metadata bullet, and their `Date` is the
day each was first recorded in this repository.

We will keep the [index](README.md) current and point Copilot at these records
through the standard's instruction snippet in
[`.github/copilot-instructions.md`](../../.github/copilot-instructions.md).

## Alternatives considered

- Keep the local format: rejected because it diverges from other wintermuted
  repositories and has no status vocabulary or dates.
- Renumber existing ADRs so adoption is 0001: rejected because the standard
  forbids reusing numbers and existing links would break.

## Consequences

Decisions have one documented location, format and status vocabulary across
wintermuted repositories, and agents are told to check them before
architectural changes. Contributors must add or update the index in the same
pull request as an ADR, and change direction through superseding ADRs rather
than rewriting accepted ones. `Status note` bullets are a local metadata
extension describing implementation state when each ADR was conformed; the
[rollout plan](../plans/hosted-development-rollout.md) remains the source of
truth for current implementation progress and evidence.
