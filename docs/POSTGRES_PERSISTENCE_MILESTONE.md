# Transactional persistence milestone: isolated PostgreSQL integration candidate

Status: implementation candidate, not an installed database. Refs #431, #445, #455, #456 and mandatory owner directive OWN-BATCH-DEVELOPMENT-20261210.

## Scope and evidence

This cohesive milestone consolidates benchmark, crash recovery, concurrency, migration, access-control and typed-contract research with the previously tested JSON repository boundary and asynchronous transaction lifecycle. Earlier consolidated research head 671c4e7 passed all four gates (run 48546877688: 9/9 Node probes, 48/48 concurrent cases, 25,440 attempted operations, 134 PostgreSQL RLS checks, restricted write and migration checks). JSON repository head 942ca72 passed all three gates. Those results do not prove this combined candidate passes.

PostgreSQL remains the leading deployment candidate based on independent-writer scaling, not a production capacity estimate. Keep JSON active until a separate reviewed migration and cutover. No automatic dual-write; no real records, secrets, production credentials or deployment. The TypeScript PostgreSQL repository is not selected by HTTP routes.

## Repository contract

The real student API uses the JSON boundary from #455, retaining authenticated scope, existing academic validation, HTTP formats and late-durability behavior. The separate PostgreSQL candidate accepts a trusted server-derived user, active term and session version, and complete validated plan commands with operation ID and expected revision. It locks the synthetic actor row, rechecks active/session/term, looks up the operation receipt before checking current revision, checks stable plan identity, invokes a mandatory in-transaction validator, and commits plan, receipt and audit together. Reads and receipt lookups also recheck scope. A rejected or ambiguous transaction does not produce a success response; a missing receipt is not evidence that an uncertain commit failed. Exact replay returns its original revision; a different request with the same operation ID is rejected. Hashes cover canonical complete payload and expected revision (object key order ignored, array order and missing/empty values meaningful). Use the same timestamp and payload on retry. Do not blindly retry, generate another operation ID or treat the current plan as an old receipt.

The transaction module distinguishes actual BEGIN/COMMIT/ROLLBACK tags, catches failed queries, rejects expired handles and discards uncertain connections. Trusted callbacks must await all queries and cannot issue transaction-control statements or external side effects. The schema and adapter fixture are research-only. The service login in the Node integration test is privileged and disposable; separate restricted-role experiments in the same CI are not proof that the TypeScript service has least-privilege production grants.

## Verification

The isolated workflow runs the previous JSON/SQLite and PostgreSQL probes, plus the actual TypeScript candidate through pinned research-only node-postgres against the disposable service. No application dependency or Bun lockfile change. The new probe checks actual plan/receipt/audit equality, denial, stale revisions, semantic replay, scoped validation, injected audit constraint failure, 12 competing-writer races, concurrent replay, session/term changes and simulated loss of a response after a real successful COMMIT. It is not a network interruption, power-loss, production throughput or full API-parity test. Record complete exact-head results before merging.

## Remaining production gates

1. Inventory all application mutation and authorization boundaries, including demand, catalogue, import, profile, identity and support. Define schema constraints and migrations for all required state.
2. Adopt a reviewed runtime driver with frozen dependency lock, pool configuration, timeouts, least-privilege roles and observable safe failure handling. Bind actor context to authenticated server identity, not request body. Validate JWT/session, active term and all academic rules against the same authoritative database transaction; the synthetic actor and allowed-group validator are not production implementations.
3. Preserve existing plan IDs, timestamps, legacy/current priorities, optional fields and stale data for reconciliation. Provide a reviewed versioned import, backup/restore and post-cutover recovery plan.
4. Define HTTP revision/operation/receipt protocol and client reconciliation without changing the existing academic policy. Exercise real Express routes, two-user access, revoked sessions, uncertain writes, catalogue/profile concurrency and browser recovery against the new engine.
5. Demonstrate staging load, restore and rollback; separately authorize production cutover. Revert this milestone to remove candidate files and restore the old JSON route helper; there is no data migration in this change.

Graphify index 53744b8 was one documentation-only commit behind base 876026d when analyzed; direct comparison confirmed four governing Markdown changes only. Impact on saveStudentPlan identifies four route callers (five mutation branches); authenticate impact is truncated; exact route, middleware and type source reviewed. Automated PR review cap exhausted. This does not assert a security certification or live migration.


## Current JSON HTTP concurrency milestone

The current single-process API issues an opaque scope-bound planVersion on GET and each confirmed mutation, including read-only selection no-ops. Older unguarded callers remain compatible. The dashboard sends X-Student-Plan-Version on wishlist, journey, whole-plan and selection requests after loading a valid version. Stale versions return HTTP 412 without writes; malformed versions return 400. Each actual JSON write stores a server-owned nonce so even identical payloads or timestamps cannot reuse the prior token. A failed pre-rename save retains the old token; after rename, uncertain durability retains the visible new token but sends no success receipt. On guarded network errors, server failures, stale versions or missing confirmation, the dashboard blocks further edits until a full read succeeds; it never automatically retries. Selection responses keep existing top-level fields and add the canonical data envelope. Existing browser demo and old clients without a token remain unguarded during compatibility rollout.

This is optimistic concurrency for the current single-process JSON store, not distributed locking or durable idempotency receipts. Future PostgreSQL activation must perform revision checks in the actual database transaction; a real operation/receipt protocol remains separate. No migration of existing rows is needed; legacy plans without a nonce are read and hashed as-is. Reverting the PR leaves harmless optional nonce fields in persisted snapshots. No academic rules, permissions or production deployment changed. Integration tests exercise all four guarded endpoints, stale and malformed versions, competing requests, account/term isolation, unguarded compatibility and save failure; frontend helper and API transport tests check reload behavior and ambiguous failures. Full exact candidate gates still required.


## Scoped operation observation and recovery

A guarded client may supply a random 128-bit operation ID in X-Student-Plan-Operation, together with the existing version precondition. The JSON repository records its scope, canonical validated request fingerprint and resulting plan version in the same atomic replacement as the plan, retaining the latest 64 actual writes per account and term. No request payload or token is stored in this receipt collection, and the browser catalogue backup excludes it. The catalogue restore allowlist preserves live receipts and ignores uploaded receipt metadata.

A repeated retained operation is rejected without a write, even if its old version no longer matches; identical and changed requests have distinct error codes. Read-only selection no-ops do not create receipts. The authenticated active-term observation endpoint returns only the operation ID, term and observed version, never the request hash or an earlier plan. The dashboard retains a pending operation in memory on uncertain or conflicted writes, checks its receipt after reloading the same account/term, and displays a neutral observation without retrying the write. A missing receipt is not proof of failure; an observed receipt after a late directory-flush error is not proof of power-loss durability. Receipt lookup and plan read are separate snapshots. Historical eviction, page reload, legacy clients without a version, or a full database restore can limit recovery. Random IDs are not credentials; current academic and authentication checks remain authoritative.

This milestone is single-process JSON behavior, not durable infinite idempotency, multi-process locking or SQL runtime activation. New guarded writes are protected by version preconditions even after a receipt is evicted. Retention and deletion policy for the whole database must be reviewed before production cutover. No automatic replay, real student data or production deployment.


### Recovery view continuity

The dashboard owns the active planner subview across an authoritative reload, rather than relying on a child component that unmounts while loading. The selected exam or timetable view survives recovery within the verified account and term; a new account/term resets to the timetable. The planner exposes its active view with aria-pressed and retains a local fallback for standalone usage. Browser coverage retains the uncertain reset and confirmed analysis-failure scenarios, adds a real competing same-account write with a stale 412 reset and read-only reconciliation, and checks the exact view, focus, persisted plan and peer account. Fixed stage names provide diagnostics without emitting payloads. The preceding #460 candidate passed 1,340 unit/API tests and four gates but failed the reset browser assertion on both viewports; this code review identifies subview loss as a concrete defect, not proof of the exact assertion that failed. Fresh exact-head CI remains mandatory.

## Academic snapshot integrity

See [academic reference integrity and private migration preflight](ACADEMIC_MIGRATION_PREFLIGHT.md) for additional restore protections and the read-only, count-only operator checkpoint. No production migration is authorized.

## Whole-snapshot transfer rehearsal

See [whole-snapshot transfer rehearsal](SNAPSHOT_TRANSFER_REHEARSAL.md). The isolated envelope verifies semantic round-trip integrity for all classified collections before a separate domain-schema conversion; it is not the runtime database.

## Domain-specific relational projection

See [domain-specific PostgreSQL projection rehearsal](DOMAIN_RELATIONAL_PROJECTION.md) for the first 24 dedicated entity tables and six relationship tables, with exact source parity and relational constraints. The remaining 11 collections stay in the verified envelope. No runtime activation.

## Complete collection projection and restricted reads

The next research candidate extends the dedicated schema to all 35 collections, independently reconstructs the unchanged baseline and tests real restricted database logins for student-plan read scope. See [domain projection](DOMAIN_RELATIONAL_PROJECTION.md#complete-collection-coverage-and-restricted-read-experiment). No production activation.
