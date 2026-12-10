# Persistence architecture: reproducible single-writer baseline

Related #431 and #423. This is a research-only slice, not an engine selection, migration, production load test or deployment.

## Run

From a clean checkout, run on Linux with Node 22.13+:

```sh
node --experimental-strip-types scripts/benchmark-persistence.mjs
```

The script imports the existing durable JSON writer rather than reimplementing it, and uses Node's built-in experimental SQLite API (no new package or runtime dependency). It creates an isolated OS temporary directory, generates only synthetic rows, and removes that directory in a finally block. It never imports the application's database singleton, reads database environment variables, or opens the installed database. The scenario increments a plan revision and appends an audit record in one snapshot or transaction. SQLite uses WAL and FULL synchronous mode, checks both settings, and guards the update by prior revision. The script alternates engine order, excludes five warm-up operations, measures 40 writes per engine/size, uses nearest-rank percentiles, and checks every final plan and audit record against the other engine and expected revisions. Payloads are 256 ASCII bytes per plan. Setup and final verification are outside the measured interval.

## Local preliminary measurements

Linux x64 isolated container, Node v22.16.0, SQLite 3.49.1, December 9, 2026. A local Git clone failed DNS resolution; the benchmark was run against a manually reconstructed copy of the exact source's writer logic (comments and formatting differ), not a full checkout. Assertions passed in this run. Re-run the committed script against the actual source on the exact candidate SHA before treating these as verified repository results. Times in milliseconds:

| Synthetic plans | JSON p50 | JSON p95 | JSON p99 | SQLite p50 | SQLite p95 | SQLite p99 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 1.228 | 1.683 | 2.688 | 0.576 | 0.738 | 2.544 |
| 1,000 | 1.644 | 2.682 | 2.970 | 0.501 | 0.903 | 0.994 |
| 10,000 | 6.605 | 7.758 | 12.384 | 0.565 | 0.716 | 1.053 |

These are single-run local timings; p99 at 40 samples is effectively the maximum. No speed threshold is asserted. Filesystem, hardware, payload, checkpoint behavior, cache, workload and concurrency affect performance. SQLite WAL/FULL and the JSON writer's file/directory flushes express durability intent, not proof of equivalent recovery under every power-loss scenario. This benchmark does not include HTTP, real schemas, network, contention, crash injection, PostgreSQL, storage volume or production users. Do not select an engine from this table alone.

## Graphify and risk

Graphify graph_stats and graphify_impact(writeDurableJson, include_risk=true) at GitHub base `96a51808dc99123fb1eb2683f70c58c2046b4ce1`: 2,324 nodes, 6,267 edges. Four direct callers in server/db/database.ts: save, commitAcademicAudit, commitCurriculumProfilePins, importBackup. Direct source confirms whole-snapshot synchronous storage and the single-process limitation. Graph links durable-database and catalog-restore-safety tests and inferred API tests; these links are not passing test evidence. No production file is changed.

## Remaining work

Run this script in isolated checkout CI and retain the output with environment and SHA. Inventory mutation/authorization boundaries; add concurrent-writer, rollback, crash/reopen, stale revision, backup and restore checks and compare an isolated PostgreSQL instance under a comparable workload. Define typed transaction contracts and an evidence-based ADR before any migration. No real data, credentials, application authorization changes or production deployment. Rollback for this slice is removal of the research files only.
