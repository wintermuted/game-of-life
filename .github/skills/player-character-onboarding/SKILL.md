---
name: player-character-onboarding
description: Guide work on this app's hosted Player Character sign-in onboarding - which steps belong to this repository (database, release environment, release) versus the Player Character operator, and where the authoritative guide and skills live. Use when asked about hosted sign-in setup, provider evidence, or releasing the hosted identity BFF.
---

# Player Character onboarding (consumer side)

Game of Life signs in through hosted Player Character. The authoritative, human-readable process lives in the provider
repository:

- Guide: https://github.com/wintermuted/player-character/blob/main/docs/onboarding-apps.md
- Agent skills: https://github.com/wintermuted/player-character/tree/main/.github/skills
  - `onboard-app`: status and steps.
  - `consumer-side`: what this app must implement.
  - `diagnose-enrollment`: stage-to-cause table.
  - `rotate-secrets`.

Read the guide before acting. Steps 2–8 (credentials, registration, lifecycle, provider release and verification) run
in Player Character and belong to its operator, `wintermuted`.

## Steps that run in this repository

1. **Database** (guide step 1). `hosted-infrastructure.yml` (`plan`, then `apply`), then `hosted-database.yml` with
   `preflight`, `inspect`, `bootstrap`, `initialize-login`, `migrate` and `verify`. Details are in
   `packages/server/docs/hosted-database.md`. The `verify` run produces the target digest the provider quotes.
2. **Release environment** (guide step 9), in environment `hosted-development`:
   - variables `HOSTED_APPROVAL_REFERENCE` and `HOSTED_INPUTS_JSON`;
   - secret `HOSTED_RUNTIME_SECRETS` with keys `GAME_OF_LIFE_CLIENT_SECRET`, storage, edge and cleanup secrets, and
     `PGPASSWORD`;
   - secret `PROVIDER_EVIDENCE_READ_TOKEN`.

   The client and cleanup secrets are the operator's vault values, the same ones in Player Character's
   `HOSTED_CLIENT_CREDENTIALS`. Never generate new ones here.

3. **Release**. Dispatch `server-identity.yml` ("Validate identity BFF") with `deploy_hosted`. It needs:
   - a first-attempt `hosted-database` `verify` run at the release SHA;
   - `provider_run_id`: a Player Character `verify-enrollment` run whose `hosted-provider-evidence` artifact is under
     six hours old;
   - `provider_source_sha`;
   - confirmation `DEPLOY`.

   See `packages/server/docs/hosted-development.md` and `hosted-release-evidence.md`.

## Rules

- Never read, print or commit secret values. Collect them through a `Get-Credential` dialog and pipe them to
  `gh secret set`.
- Workflows are dispatched on `master` by the owner, first attempt only. Never use "Re-run"; dispatch again.
- If provider evidence has expired or failed, the fix is in Player Character: release the provider again, then run
  `verify-enrollment` again. Don't work around it here.
