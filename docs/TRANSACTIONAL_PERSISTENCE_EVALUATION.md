# Transactional persistence evaluation: first baseline

Issue [#431](https://github.com/mohammadrezamie/DarsChin/issues/431), related to quality-first modernization #423. Evidence date: 2026-12-09. No engine decision, production migration or release authorization.

## Current implementation and impact

Graphify index and GitHub main both at `516c0298d40cdd2c8964125f1dbfc46a0e139127`. The rank-files query found `server/db/database.ts`; file-neighbors reports 80 indexed related files (including routes, tests and shared types; not necessarily 80 direct callers). Exact source inspection: public mutable DatabaseSchema, save() writes the full snapshot via writeDurableJson; that helper serializes, writes a private temporary file, fsyncs, renames and fsyncs the containing directory on POSIX. It explicitly documents single-process operation and is not a cross-process transaction system. Existing safety behavior must remain intact.

## Reproducible experiment

Run `node --experimental-strip-types scripts/benchmark-persistence.mjs` with Node 22.13+ (node:sqlite and type stripping may be experimental). Uses the existing JSON writer and a disposable SQLite candidate, WAL and synchronous FULL. No production data, credentials, application startup or network connections. Changes one synthetic student plan plus appends an audit event per transaction, alternates writer order, excludes five warmups, measures 40 sequential writes at each size; verifies both final states including every plan and audit event. Private temporary directory removed on exit.

First run: Linux sandbox, Node 22.16.0, SQLite 3.49.1. Git clone unavailable due to DNS; the current writeDurableJson function was transcribed from the exact GitHub source (comments and formatting omitted) and the benchmark script executed in a temporary local directory. This is a local experiment, not exact-commit CI. PostgreSQL was not installed.

| Synthetic plans | JSON bytes at end | JSON p50 ms | JSON p95 ms | SQLite p50 ms | SQLite p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 100 | 32635 | 1.131 | 1.639 | 0.501 | 0.660 |
| 1000 | 293635 | 1.843 | 2.340 | 0.332 | 0.653 |
| 10000 | 2912635 | 9.124 | 10.599 | 0.526 | 0.833 |

All final-state assertions passed. At 10,000 synthetic plans this run's p95 ratio is approximately 12.7. This is not a production latency estimate: one process, one synthetic operation shape, one run, no network/HTTP, no competing writers, no crash injection, no full DatabaseSchema, no application authorization, no hardware-controlled disk measurement. The candidates differ in layout by design (whole snapshot versus indexed row transaction); durability equivalence is not proven. The SQLite prototype stores row payloads as JSON and is not a final relational schema. Do not select SQLite or claim PostgreSQL speed from this result.

## Next experiments and migration guardrails

- Rerun from exact checkout and publish repeat distributions; include concurrent writes, rollback, stale revision, unique constraints, audit atomicity and recovery from forced interruption.
- Evaluate a disposable PostgreSQL candidate using identical logical workload and documented durability settings. Compare throughput, correctness, latency, backup/restore, operational burden, migrations and resource usage.
- Inventory mutation contracts using Graphify plus direct source search; cover permissions, academic scope, audit, credentials, OTP, imports, sync and backups. Introduce typed transactional boundaries incrementally; preserve IDs and verified semantics. No direct replacement of the public mutable database object until dependent routes/tests are accounted for.
- Select a candidate in a reviewed architecture decision record. Keep the existing JSON safeguards, preserve compatibility and rollback, and prohibit touching real data before a tested migration/restore procedure and separate deployment approval.

## Second experiment: revision checks and transaction recovery

Run on Linux with Node 22.13+ using `node scripts/check-transactional-persistence.mjs`. Local execution on Linux Node v22.16.0 and SQLite 3.49.1 completed six assertions groups successfully: stale writer rejected, injected failure after update rolls back, retry commits one revision and audit, unrelated synthetic identity unchanged, missing plan causes no update or audit, and forced termination of a child process before COMMIT preserves the previous committed state (integrity_check ok). The local script was run independently of a repository checkout; committed source is the same probe with equivalent SQL string quoting. No database or application secrets used. The child process receives only the probe-created temporary file; the script accepts no external database path. The probe cleans up its own temporary directory.

Two SQLite connections read the same initial revision, then submit sequential conflicting writes. This demonstrates optimistic revision checking across connections, not concurrent write throughput or lock-contention performance. The forced termination tests an uncommitted transaction, not hardware power loss, durability after acknowledged commit, or distributed failover. It does not validate application authorization, PostgreSQL, or actual migration. A candidate schema here is intentionally minimal.

Graphify current index/main 516c029: database.ts has 48 direct linked test results; student route neighbors include auth, schema validation, eligibility, conflict and durability modules. Direct student.ts inspection shows existing plan write/rollback code at lines 349–358. Future migration must preserve its existing scope and validation semantics. Existing production routes remain unchanged. The next step is a disposable PostgreSQL implementation of the same contracts, including competing writers and post-commit recovery.

## Third experiment: concurrent writers

Run `node scripts/check-persistence-contention.mjs` with Node 22.13+ under an external 30-second execution timeout. Local run (Linux, Node 22.16.0, SQLite 3.49.1) used four concurrent worker threads, independent database connections, WAL and synchronous FULL. A shared barrier makes all four initially read revision zero. Every worker must commit 100 operations to the same synthetic record using conditional revision updates and an audit insert in one transaction. Stale reads must roll back and retry; no silent lost writes are allowed. The assertions require final revision 400, exactly 400 audit records with contiguous revisions, every unique operation ID, at least three stale conflicts and integrity_check ok.

Observed one run: 400/400 committed, four stale attempts rejected and retried (one per worker), no missing or duplicate operations, integrity ok, 286 ms total including worker startup. All assertions passed. The previous sequential probe remains separate. These are local synthetic results, not production throughput or exact-HEAD CI; thread scheduling, filesystem and workload affect timing. No HTTP, real plans, network, competing processes on separate hosts, PostgreSQL, or application-level security validation. This probe uses only an internally created temporary database and removes it on exit. The shared barrier intentionally tests stale revision collisions; it does not measure typical student behavior.

Graphify current index/main 516c029 confirmed 80 related database files. No runtime application or migration change. PostgreSQL prototype and operational recovery tests remain open. No production deployment.

## Fourth experiment: disposable PostgreSQL comparison

A dedicated pull-request workflow starts a fresh PostgreSQL 17 service container with a synthetic database and no published host ports. The probe runs inside that service using its local socket, accepts no external database address, and never starts the application. The SQL model implements a conditional revision update and audit insertion in a single transaction. Four concurrent shell writers each attempt 25 unique operations with bounded retries; assertions require exactly 100 contiguous audit revisions, all expected operation IDs, at least three stale attempts, and an unchanged second record. A deliberately raised exception and an audit uniqueness violation must leave the preceding committed state intact. One explicit retry advances the revision once. The workflow records server version and elapsed time (including psql startup), not a comparable engine-only latency result. The image tag is a candidate major-version baseline, not a pinned production image; record resolved version in logs. No PostgreSQL binaries or Docker were available in the local sandbox. Execution on the disposable CI service is required; no PostgreSQL result is claimed yet. This probe does not establish full migration, application authorization, crash recovery or production capacity. Graphify 516c029 confirmed the database dependency graph (80 related files); runtime source remains unchanged.

## Executed PostgreSQL evidence and reproducibility checkpoint

GitHub Actions [run 48360848301](https://github.com/mohammadrezamie/DarsChin/actions/runs/48360848301), job 148506654499, completed successfully on December 9, 2026. The checkout was merge commit `06330ded1a42a745e068c013955fa8e8ee38c358` combining head `fe295429a2e9f5ee258635d26f3dc4b620f14475` and base `516c0298d40cdd2c8964125f1dbfc46a0e139127`. PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1), four writers: 100/100 unique committed operations, 241 stale attempts safely rejected and retried, 5,224 ms including repeated psql startups. Both injected failure and duplicate-operation rollback, a single explicit retry, and the unchanged second record passed. No application migration, crash recovery or comparable cross-engine throughput claim follows from this evidence.

The expanded workflow runs the existing three JSON/SQLite scripts as a separate job on Node 22.16.0, including the actual repository durable-json writer, with per-command timeouts and no package or external database dependencies. The previous locally reported measurements are not substitutes for this exact-checkout run. Both jobs must pass on the new revision. The PostgreSQL probe remains unchanged. Graphify index and current main `e731eb4d29332d16781d4fd080ef9274025a336a` match; database.ts has 80 related files and 48 linked test results. No runtime source, secrets, production deployment or engine decision changed.
