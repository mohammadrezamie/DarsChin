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
