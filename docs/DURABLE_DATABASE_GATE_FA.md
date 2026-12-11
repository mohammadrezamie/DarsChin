# P0: Student database durability and fail-closed startup

Date: October 26, 2026
**Scope: the DarsChin repository only.** This change did not modify the VPS, MariaDB, Nginx, TakinTech, or any other repository.

## Problems found in the code

1. The previous database writer used `writeFileSync` with a fixed temporary path before renaming it over `darschyn-db.json`. This normally made replacement atomic for a single process, but a crash could leave the temporary file, and neither file data nor directory metadata was guaranteed to be flushed.
2. Outside `NODE_ENV=production`, an invalid existing JSON file could produce a warning and fall back to seed data. Staging and development may also contain real data; automatically replacing it is unsafe.
3. When the data directory is wrong or its volume is disconnected, startup could create a new database. During normal operation this must not appear as a healthy service with zero students.

## Changes

- `writeDurableJson` in `server/db/durable-json.ts` serializes JSON in memory, opens a uniquely named temporary file in the same directory with `wx` and mode `0600`, writes and syncs it, closes it, atomically renames it, and syncs the directory on POSIX. An error **before rename** leaves the original intact and removes the temporary file.
- `readPersistedJson` rejects malformed JSON, invalid root or user collections, and duplicate student IDs in every environment. It does not substitute seed data or silently remove duplicate accounts.
- After verified first-time provisioning, `DARSCHYN_REQUIRE_EXISTING_DB=true` makes every later start fail with a nonzero exit if the database is absent. For **first-time provisioning**, it must be `false` so the initial synthetic data and root administration account can be created only at the intended path. After a successful backup and restore rehearsal and verification of the mount and ownership, change it to `true` in a controlled environment update.
- This setting is a **deployment gate**, not an automatic migration. Keep `DARSCHYN_DATA_DIR` outside release directories and separate from TakinTech.

## Synthetic QA evidence and release rejection criteria

- `tests/durable-database.test.ts` covers creation and updates, mode `0600`, temporary-file cleanup, serialization and rename failures, retaining the previous version, rejecting invalid JSON, and failing closed when the database is absent.
- `scripts/smoke-api.cjs` uses real Express with `NODE_ENV=production` and a temporary directory. It exercises CAPTCHA login, persisted history after restart, a port error, and **two independent startup failures** with `DARSCHYN_REQUIRE_EXISTING_DB=true`: a directory with no database and a deliberately damaged file. Both must exit with status 1. The damaged file must retain its exact bytes and no new database may be created.
- Run the full suite with `bun run qa:full`, isolated data, and the same commit's `bun.lock`. Do not declare a real release ready until actual backup and restore have been tested and journal, service, and health checks are stable.

## Operator steps for a provisioned server (not performed in this record)

1. **Do not run cleanup commands** against current data. Investigate the prior `darschyn.service` restart loop using status, a journal with secrets redacted, UID/GID, and the actual file path. Do not restart TakinTech or mail services.
2. Provision an isolated release with a private data directory only when there truly is no earlier data. **A missing file alone does not establish that this is a first install.**
3. Verify the actual path and administrator account, persistence after restart, restoration from backup, and the commit SHA. Then set `DARSCHYN_REQUIRE_EXISTING_DB=true` only in DarsChin's environment and record the change.
4. Fail closed on unexpected 500, 404, or 503 responses or startup failure. Do not force replacement or reseeding. Restore only from a verified backup and account for student changes before recovering.

## Technical limits: this is not high-scale storage

- Atomic file replacement with `fsync` does not provide multi-request or multi-Node transactions. Writes are synchronous and replace the entire JSON document. Higher user counts and CAPTCHA traffic increase I/O cost and latency.
- This design does not guarantee multi-instance operation, optimistic locking, cross-process consistency, database failover, or online backups. Multi-server use requires transactional storage, shared queue or cache where appropriate, and a migration with a planned snapshot and rollback.
- Mode `0600` is enforced on **new files**. Inspect the VPS directory, older copies, disk space and quotas, and real restore behavior separately before release; those checks had not been performed.
- Do not leave `DARSCHYN_REQUIRE_EXISTING_DB=false` on a public service after provisioning. This is an operator decision; this change does not enable it on the VPS.

**No other repository or production server was changed.**
