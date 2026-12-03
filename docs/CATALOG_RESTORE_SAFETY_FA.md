# P0: Safe catalog restore without rolling back live student data

**Original record: October 28, 2026 (1405/08/06).** This English edition preserves the dated implementation and test evidence. The work covered DarsChin and an isolated test environment only; it did not alter a production server or another repository.

## What failed

`POST /api/admin/restore` previously replaced in-memory `db.data` before confirming that the file write succeeded. If rename or disk I/O failed, the old file remained while the service read the new data. A later write could then silently overwrite student changes.

The previous restore also replaced student collections from an old backup while keeping the current user accounts. That could lose schedules and survey history and leave mismatched records. Administrator backup exports could also include confidential SMS provider settings.

## Web restore contract

- The route restores **only the academic catalog** from a complete, valid snapshot: universities, branches, majors, cohorts, curricula, courses, rules, and offerings. Restoring user accounts and personal responses through the browser is deliberately not allowed.
- Current accounts, password records, JWT session versions, student plans and course history, surveys and responses, support and audit history, OTP and CAPTCHA data, SMS settings and history, current academic settings, and sync/import state remain unchanged.
- Required collections must exist as arrays and have valid, unique IDs. An incomplete or inconsistent snapshot returns HTTP 400. Before writing, the service validates references from chart courses, offerings, current student plans, course history, and surveys against the replacement catalog. An incompatible snapshot changes neither memory nor disk.
- The service builds a separate candidate first. `writeDurableJson` fsyncs a temporary file with `0600` permissions and renames it; memory changes only after the rename succeeds. If the directory flush fails after rename, live memory still matches the visible file, but the API reports an error and an operator must investigate the disk.
- Administrator downloads no longer include SMS credentials, settings, or send history. They can still contain identity and support records and student responses. Treat the whole backup as confidential; do not put it in a public channel or repository.
- The API success message says that only the catalog was restored and current student data remains unchanged.

## Full disaster recovery is separate

Restoring accounts, plans, and survey data after disk loss requires an offline procedure: stop all writes, verify an encrypted backup and its checksum, check the entire schema and application version, and rehearse the restore in isolation. The browser endpoint is not a disaster recovery tool.

The JSON datastore remains single-process. It does not provide production-grade concurrency or multi-instance coordination. A transactional database, encrypted backups, and a real recovery rehearsal are needed before broad student onboarding.

## Acceptance checks and original evidence

`tests/catalog-restore-safety.test.ts` covers incomplete input, duplicate IDs, preservation of personal data and confidential settings, rejection when a replacement severs references from current student plans, and injected rename and fsync failures. Test with synthetic data in a temporary directory, run `bun run qa:full`, and record separate administrator workflow and exact-commit evidence in the PR.

During the October 28 gate, the production-mode API correctly rejected the application's own old synthetic snapshot: `universities: []` omitted `univ-azad`, which branches and charts referenced, and rule `pr-18` referenced missing course `crs-power-lab`. The patch corrected the synthetic data instead of weakening validation. It added the general university record and removed the dangling rule. Do not infer official university rules from those sample records. Existing databases do not change automatically; fixing old catalogs requires a backup and a reviewed operating procedure.

The historical integrated `bun run qa:full` passed with a frozen Bun install, TypeScript, 335 tests across 62 files, extension packaging, Vite and Express builds, and production-mode API smoke with temporary data. The API returned HTTP 400 for a broken backup and HTTP 200 for a catalog-only restore. Two additional tests covered synthetic reference integrity. This evidence does not establish VPS health, real Safari coverage, or successful restore from a live backup.
