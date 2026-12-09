# Shared-account cleanup contract (local integration)

Player Character owns password reauthentication, explicit cross-app confirmation,
durable deletion jobs, all-device revocation, retries and pending/failed/completed
status. Game of Life does not initiate deletion from browser-supplied user IDs.
Its authenticated Account page exposes a review link only when cleanup is
operator-enrolled. The link opens a separate tab through `/account/deletion`;
the BFF redirects to its configured issuer origin's `/account/deletion`, never
to a browser-supplied destination. Opening the page does not delete anything.
There is no new hosted deployment or automatic synchronization.

## Enrollment and request

Configure `GAME_OF_LIFE_CLEANUP_SECRET_FILE` with a read-only file containing
at least 32 cryptographically random bytes encoded as base64url (43 characters
minimum). Use a separate bearer per enrolled app instance; never reuse an OAuth
client secret, provider storage key, browser cookie or end-user token. Keep the
existing storage secret stable across restart and bearer rotation.

The provider's `SHARED_DELETION_APPS_FILE` contains operator-owned entries:

```json
[
  {
    "appId": "life-a",
    "clientId": "the-enrolled-confidential-client-id",
    "name": "Game of Life A",
    "cleanupUrl": "https://app-a.example.com:3443/api/account-cleanup",
    "secretFile": "/deletion/a.secret"
  }
]
```

The destination accepts only `POST /api/account-cleanup`, with
`Authorization: Bearer <dedicated secret>` and `Content-Type: application/json`.
The existing private TLS ingress and public BFF listener use the same dispatcher.
The host must match the configured app/ingress host. Production requires HTTPS;
HTTP is restricted to the existing explicitly enabled local harness.

```json
{
  "version": 1,
  "operationId": "c1ff7f5a-08fe-4fc7-b105-07e6bcc82b3c",
  "issuer": "https://identity.example.com/api/auth",
  "subject": "immutable-provider-subject",
  "requestedAt": "2026-12-08T22:45:14.264Z"
}
```

Exactly these five fields are accepted, with an exact issuer match, UUID
operation ID, nonempty immutable subject (maximum 512 characters), canonical
millisecond UTC timestamp, and a 4 KB request limit. No email, username, local
user ID, callback URL or client-supplied application selector is accepted.
Application binding comes from the operator-enrolled endpoint, dedicated
bearer and BFF client configuration. Authentication is timing-safe and occurs
before body parsing. An absent enrollment is 503, not unauthenticated success.

Only a committed purge returns **200**:

```json
{
  "version": 1,
  "operationId": "c1ff7f5a-08fe-4fc7-b105-07e6bcc82b3c",
  "status": "completed"
}
```

The same operation and identity repeats this acknowledgment after restart,
including an unknown subject (a fenced no-op). Reusing an operation for a
different identity or BFF client returns 409. Malformed binding/schema is 400;
an incorrect bearer is 401; dependencies/transactions that fail return 503,
never a completion-shaped response. Provider delivery uses a finite timeout,
no redirects, and exact 200 acknowledgment validation. Transient errors are
retried durably; permanent 400/401/403/404/409 responses need operator remediation.
The provider must not remove its account or report completion until every
snapshotted enrolled app acknowledges.

## Atomicity and stale admission

Migration 004 atomically deletes the exact issuer/subject mapping and cascades
to **all** its boards (including erased-content deletion tombstones and import
receipts) and encrypted local sessions. Known session-linked logout replay and
revocation metadata are purged in the same transaction. The acknowledgment and
account fence commit with the purge; process failure rolls back everything.
Board content/ownership remains immutable to the runtime outside its existing
column grants; direct board DELETE and app-user UPDATE remain prohibited.

An account-level PostgreSQL advisory lock serializes callback mapping creation,
protected session admission and cleanup. Callback authority is checked **inside**
this lock, not before waiting for it. A committed fence rejects mapping/session
creation even for an unknown subject. Cascading foreign keys serialize in-flight
board inserts/updates against mapping deletion; a stale admitted request cannot
recreate a missing account or board. Existing sid locks and fail-closed
introspection, rotation, activity, CSRF, Origin and logout checks remain in force.

The provider must commit deletion fencing/all-device revocation **before**
calling apps, never hold its account transaction across network callbacks,
reject new login/grants/introspection for deleting/deleted identities, and never
reuse immutable subjects. This avoids both cross-service deadlock and old
credentials becoming valid after retention expires.

Browser originals, anonymous editor state, local unsaved grids, shared pattern
catalogs and other accounts are not touched. The cleanup service cannot access
browser storage. Existing UI session-expiry handling disconnects account
destinations without resetting the editor.

## Retention and operations

Completed acknowledgments contain only operation UUID, completion time, and an
HMAC-SHA256 binding of the exact issuer/subject/client with a domain-separated
storage-secret key. This binding **is pseudonymous personal linkage**, not
anonymous/non-PII data. Raw subject, issuer, tokens, username, board contents and
requested timestamp are not copied into acknowledgments.

Completed acknowledgments/fences are retained **30 days**. Previously unlinked
sid revocation tombstones (including legacy rows assigned expiry by migration 004) are retained at most 30 days, far longer than the one-hour opaque-token and
ten-minute callback lifetimes. Expired transactions, sessions and signed-logout
replay records retain their existing expiration semantics.

The BFF sweeps at startup and every 60 seconds through `Store.prune()`, and
ordinary login/logout also runs the sweep. Sweep errors are logged and retried
on the next tick, never converted into deletion success. A stopped service
sweeps on restart; operators must monitor failures and keep it running to meet
the retention policy. The provider separately retains completed job/status
records for 30 days; pending/failed jobs remain until resolved. Consumer work
has no partial/pending row: it either commits the whole purge or lets the durable
provider job retry.

After expiration, a very late operation may execute as a fresh fenced no-op;
conflicting reuse is guaranteed only during the 30-day window. Continued safety
then relies on permanent provider subject nonreuse and authoritative admission,
not indefinite consumer retention of account identity. Application/database
backups and provider backups must follow the same documented local 30-day
maximum; this milestone does not configure hosted backup infrastructure.

## Verification

`compose.cleanup.verify.yaml` runs migrations and server tests with a disposable
PostgreSQL database, no published database port and the actual least-privilege
runtime role. Generate separate private `runtime` and `migration` password
files and set `CLEANUP_TEST_SECRETS` to that directory. Use a unique Compose
project; always remove its volumes and generated credentials after the run.

The paired browser gate is opt-in:

```powershell
& .\packages\server\scripts\local.ps1 verify -SharedDeletion
```

It uses both enrolled BFF instances and published immutable provider commit
`127334fb9ab51b0419814d023583cfe99607ab5f`. The existing browser CI job includes
this gate after the original compatibility suite. Optional unpublished provider
patches remain explicit, local-only inputs against that pin, with their SHA-256
recorded in the disposable manifest.

For a shorter deletion-only diagnostic, add `-DeletionOnly` to that command.
Its `deletion-results.json` explicitly excludes the original compatibility
suite; it is not a substitute for the full gate. Both modes use real browser
reauthentication and explicit confirmation, two enrolled apps, another device
and an unrelated account. An external test-only proxy exercises permanent
authentication rejection, transient failure and a lost acknowledgment after
the actual consumer purge. Native retry deadlines, clocks and production
rate/idle policies remain unchanged.
