# Hosted acceptance: bounded, explicitly approved fixtures

## Status and authority

This is source preparation for stage F of the
[hosted rollout](../../../docs/plans/hosted-development-rollout.md), **not hosted
acceptance evidence**. No fixture accounts, credentials or hosted browser
execution have been approved or supplied. Database lifecycle PR143 was still
unmerged when this workstream was prepared; no readiness is inferred from its
source. Do not dispatch this workflow until the database, provider enrollment,
runtime release and approval gates have independently passed.

The only targets are:

- Consumer: `https://game-of-life-development.wintermuted.workers.dev`
- Issuer: `https://player-character-hosted-development.wintermuted.workers.dev/api/auth`

`.github/workflows/hosted-acceptance.yml` is separate from release. It has only a
manual dispatch trigger: no schedule, push trigger, workflow chaining, automatic
rerun or keepalive. It deploys nothing, installs no fixtures, changes no
enrollment, accesses no database and receives no admin, cleanup, signing,
deployment or infrastructure credentials. Do not dispatch it as part of this
source-preparation assignment.

## What the scoped browser runner does

The runner reuses the existing anonymous HTTPS verifier and board snapshot
validator, and the same React sign-in/save/list/load/logout controls and
revision/import contracts exercised by the local real-provider suite. It does
not transplant the large local controller, replace the provider or weaken TLS.

After approval validation, a fresh headless browser uses two isolated contexts
and existing, explicitly allowlisted test accounts. It checks:

- Anonymous HTML/no-store/HSTS, private route denial and secure CSRF cookies.
- Real provider authorization with the exact enrolled client, HTTPS callback,
  issuer, code/state/nonce and S256; consumed callback rejection, expected opaque
  consumer identity and username, host-only Secure/HttpOnly/SameSite=Lax cookies.
- Browser save/list/load of a colored private board; both directions of private
  list/read/update/delete denial between the approved consumer identities;
  revisions, stale-write rejection and idempotent import receipts. Loading starts
  from a different editor grid and must restore the saved cells; imports must
  return a valid record with the expected snapshot, persist at its returned ID
  and reuse that same record on retry.
- Negative CSRF/origin login and board requests; malformed backchannel rejection.
- Provider-confirmed logout completion and anonymous consumer session afterward,
  while the other account stays signed in.

Only explicit fixture writes occur. Each fixture retains its newly saved board
and imported copy for inspection; there is no automatic board purge, credential
reset, registration, account recovery or account deletion, even on failure. A
failed or interrupted run may leave partial fixture boards or a provider
session. Reconcile manually under a separate approved scope; never clean up by
username prefix or by deleting every account/board. A new run needs a fresh
approval rather than retrying an uncertain mutation.

The existing local suites (`verify.mjs`, `verify-session.mjs`,
`verify-deletion.mjs`, `verify-shared-deletion.mjs`, board and lifecycle tests)
remain unchanged. Their real-provider signed TLS callbacks, replay safety,
quotas/rate windows, idle/absolute expiry, actual issuer/subject mappings,
transactional purge, acknowledgment/retry and race-fencing checks remain
required local evidence. Local Docker/SQL fault injection must **not** be pointed
at hosted services.

## Protected fixture approval contract

An operator must first arrange two **existing dedicated disposable accounts**
with the provider owner. No accounts are invented by this automation.
Use neither real-user accounts nor accounts connected to real data in another
consumer. A naming prefix is only an additional guard, never proof of consent or
test-only ownership.

Before any real run, explicitly create/configure the `hosted-acceptance`
GitHub environment, restrict deployments to `master`, and enable required
reviewers/prevent self-approval where the repository's plan supports them.
Check the protections actually available; do not claim a protected review gate
merely because the workflow names an environment. If reviewers are unavailable,
record that limitation and obtain explicit owner approval for the exact run,
source and scope. No environment provisioning is authorized by this document.

Proposed inputs below are contracts, **not installed secrets**. In that
environment only:

| Input                                   | Custody and scope                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `vars.HOSTED_ACCEPTANCE_APPROVAL`       | Reviewed JSON binding exact source/target/client and two provider-attested test-only fixture mappings; no passwords |
| `secrets.HOSTED_ACCEPTANCE_CREDENTIALS` | JSON of existing test passwords keyed only by the two approved fixture IDs; runner step only                        |

The approval variable has exactly this shape (descriptive placeholders below
must be replaced with actual approved values, not used as fixtures):

```json
{
  "schemaVersion": 1,
  "revision": "<reviewed 40-character master SHA>",
  "origin": "https://game-of-life-development.wintermuted.workers.dev",
  "issuer": "https://player-character-hosted-development.wintermuted.workers.dev/api/auth",
  "clientId": "<actual enrolled consumer client ID>",
  "approvalReference": "<recorded owner approval reference>",
  "expiresAt": "<ISO timestamp in the future, at most 24 hours away>",
  "scopes": ["sign-in", "private-boards", "logout"],
  "fixtures": [
    {
      "fixtureId": "hosted-acceptance-a",
      "username": "hosted-acceptance-<approved first fixture>",
      "subject": "<provider-attested first immutable subject>",
      "userId": "<verified first opaque consumer user ID>",
      "testOnly": true
    },
    {
      "fixtureId": "hosted-acceptance-b",
      "username": "hosted-acceptance-<approved second fixture>",
      "subject": "<provider-attested second immutable subject>",
      "userId": "<verified second opaque consumer user ID>",
      "testOnly": true
    }
  ]
}
```

The secret has exactly the two approved fixture IDs, each with a `password`
field and no other fields. Do not paste credentials into dispatch inputs,
issues, artifacts, terminals with tracing, reports or this document. The
approval must be unexpired at execution and identifies distinct fixture IDs,
usernames, provider subjects and consumer user IDs. Unknown keys, foreign
targets, extra credential accounts and mixed deletion scope are rejected
before network activity.

**Identity binding limitation:** public `/api/session` deliberately returns
opaque `userId` and `username`, not issuer/subject. The runner compares them
against the protected mapping; it cannot independently attest that mapping.
An authorized provider/consumer observer must supply the actual issuer/subject
mapping evidence without exposing tokens or granting this browser database
access. Do not treat different usernames alone as issuer/subject isolation, or
claim this browser check proves same-subject/different-issuer separation.
That remains local coverage plus pending authoritative hosted evidence.

## Manual CI/browser execution controls

When and only when a separate execution approval exists, an authorized operator
selects the canonical **Hosted acceptance (explicit fixtures only)** workflow
on `master`, using:

| Dispatch field           | Required value                                                             |
| ------------------------ | -------------------------------------------------------------------------- |
| `reviewed_sha`           | Exact checked-out `master` SHA, equal to the protected approval's revision |
| `approval_reference`     | Exact recorded reference from that approval                                |
| `execute_browser`        | Explicit `true` authorizing this run's fixture board writes/sign-in/logout |
| `destructive_acceptance` | `false`; `true` is deliberately refused                                    |

First attempts only; use a new reviewed dispatch/approval after reconciliation,
not “Re-run jobs”. The contract job uses no hosted credentials; the browser job
receives environment inputs only after that job and the environment gate.
Execution is serialized and bounded by a 15-minute browser-job timeout.
The browser job runs in the lockfile's `mcr.microsoft.com/playwright` image,
which already has Chromium and its system libraries, so it installs nothing
through apt; its first step after `npm ci` fails unless the image matches the
lockfile.
Do not cancel an in-progress run casually: interruption is not rollback.

No automatic activity clicking, clock manipulation, timer suppression, rate
limit bypass, retries of credential attempts, sleep-prevention requests or
periodic health probes are added. Normal application lifecycle checks can
occur while its pages are open; closing the browser ends those. Natural expiry
or rate/quota denial fails this scope rather than being worked around. A
suspension/idle experiment requires a separate bounded operator observation
window with the browser closed, not a poll-until-awake loop.

## Evidence contract and remaining stage-F gates

Only `tmp/hosted-acceptance/acceptance.json` is uploaded as
`hosted-acceptance-evidence`, retained seven days. The report binds schema
version/kind, canonical workflow path, exact reviewed source, run ID and attempt,
fixed consumer/issuer and a digest of the normalized approval. It contains fixed
check names and pending evidence only: no passwords, fixture usernames/subjects,
consumer IDs, session/storage state, callback URLs, authorization codes, board
payloads, screenshots, traces, HAR, HTML, page console or raw exception messages.
Failures emit only a fixed phase label. Do not add blanket `always()` uploads
of a browser output directory.

`status: "passed-scoped"` means **only the named browser scope completed**.
`hostedAcceptanceComplete` is always `false`; neither this report nor a green
workflow is full hosted readiness or permission to release. Preflight failures
can produce no report; a missing artifact is never success. Verify authenticated
canonical GitHub run metadata, first attempt, conclusion, exact head SHA and
artifact identity; a report's self-described run ID alone is not evidence.
This runner has no authority to attest the deployed image/config revision;
correlate separately with approved release evidence.

| Stage-F gate                | Pending hosted evidence / safe interface needed                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Provider subject binding    | Owner-attested immutable issuer/subject/client/userId mapping for both disposable fixtures; currently browser-only opaque identity comparison                                                                      |
| Session lifetime and budget | Real activity/renewal, idle/absolute expiry, rate/quota measurements without periodic keepalive; no shortened hosted policy or credential hammering                                                                |
| Persistence                 | Approved replacement/suspension and post-wake reads of these exact fixture boards; no replacement privileges in this runner                                                                                        |
| Logout                      | Genuine signed provider callback delivery, sid-scoped revocation and valid-message replay/invalid-signature checks via provider-owned observation; malformed-token rejection alone is insufficient                 |
| Account deletion            | Independently approved destructive subject-bound fixture, impact inventory across **all** enrolled consumers, authoritative observer/driver and separate scope; see below                                          |
| Cleanup                     | Dedicated bearer denial, atomic purge including board/import receipts, matching acknowledgment, native retries/backoff and lost-ack idempotence, stale admission/write fencing; no live proxy/enrollment injection |
| Scheduling                  | Real hourly provider scheduler delivery and consumer wake-time pruning; browser must not trigger the runner or keep either service awake                                                                           |
| Storage isolation           | Actual local grants and bidirectional foreign-endpoint denial from owner-controlled checks; no cross-project runtime credentials here                                                                              |
| Idle and recovery           | Genuine Neon/container sleep, usage/quota observations, restore window, 30-day pseudonymous pruning and protected recovery custody; backups are not immediately erased by account deletion                         |

### Destructive deletion remains independently blocked

Setting `destructive_acceptance=true` always fails before network activity.
This is intentional, not a skipped passing test. No public hosted interface
currently provides the authoritative subject binding and safe delivery/purge/
acknowledgment/fencing observations required to perform this test honestly.

A future separately reviewed driver must bind a new owner approval to the
exact disposable issuer/subject, consumer/client enrollment, impact inventory,
revision, operation ID and expiry. It must verify the signed-in subject
authoritatively before presenting provider password reauthentication and the
existing “DELETE MY SHARED ACCOUNT” confirmation. A browser label or arbitrary
username dispatch input is insufficient. It must never reset a password to
gain access, reuse a real account, call global deletion runners, replace shared
enrollment or expose a general cleanup bearer in browser code.

The separate hosted evidence must show every device revoked before cleanup,
atomic purge and matching acknowledgment, genuine retries/stale-admission and
write fencing, and unaffected survivor data. Retry/fault injection requires
provider-owner isolation rather than altering the live shared system. Until
these interfaces and approvals exist, retain the local real-provider deletion
suite as **local** evidence and mark the hosted deletion row pending.

## Disposable local contract checks

These tests use synthetic in-memory fixtures, make no hosted requests and need
no credentials or deployment. They cover approval refusal, target/source binding,
destructive/rerun refusal, exact authorization, isolation/stale-write failures
and duplicate import detection:

```powershell
node --import tsx --test packages\server\scripts\hosted-acceptance-contract.spec.ts packages\server\scripts\hosted-acceptance.spec.ts
```

This command is not the local full real-provider suite and not a hosted browser
run. Keep existing CI real-provider jobs in place.
