# Atomic legacy sync and manager review staging

**Original record: November 1, 2026.** This describes the historical Educationalyar extension's `/api/sync` workflow. It is not evidence that Educationalyar or Me'yar is connected live. The corrections prevent partial persistence and cap incoming data while keeping student submissions separate from confirmed offerings.

## Original failure

Sync creates a `RUNNING` job, receives raw chunks, and converts detected offerings into `importBatches` and `importRecords` for manager review after the final chunk. Several separate `db.save()` calls could leave job state, private raw snapshots, the review queue, and disk data out of sync when writing or conversion failed. Retrying could process the same data unreliably or encounter a completed job that was not durable.

## Corrected behavior

- Each logical operation saves once in the single-process datastore: create a job, append an intermediate chunk, receive and convert the final chunk while removing raw data, or retry finalization of an already stored chunk. The API never reports success before the final `db.save()`.
- A persistence failure restores in-memory job status and counters, `syncSnapshots`, `importBatches`, and `importRecords`. The public response is HTTP 503 with no exception details or database path. Invalid content, such as invalid scheduling data, is durably marked `FAILED` before HTTP 422 is returned.
- Retrying the identical final chunk after a disk failure creates only one review batch. `AWAITING_REVIEW` does not publish an offering; publication still requires an authorized manager and separate checks.
- Each job accepts at most 64 chunks and 8,000,000 bytes of raw records. Each user may have at most ten unfinished jobs at once. The API checks before writing and returns HTTP 413 or 429 as applicable. Split larger batches into separate jobs only after reviewing the previous status. Unfinished-job cleanup requires a separate authorized policy; do not silently delete student data.

## Acceptance checks and boundaries

`tests/sync-atomic-persistence.test.ts` covers disk failure during job creation, intermediate writes, valid and invalid finalization, repeated finalization, removal of raw data, staging one batch without publishing an offering, non-disclosure of a synthetic secret, and the chunk, byte, and unfinished-job limits. `tests/sync-review-staging.test.ts` and `tests/sync-validation.test.ts` must also pass.

This does not guarantee transactions across Nodes or processes, or recovery after a crash following commit. Public scale requires a suitable transactional datastore and shared locking or queueing. The historical work did not connect a real university service, enable general-education rules, or use real student data. Existing VPS and GitHub connections, history cleanup policy, and other repositories were unchanged. Owner-only actions remain in the [security checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md).
