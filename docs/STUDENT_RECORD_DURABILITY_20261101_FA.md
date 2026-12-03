# Durable student profiles and course history

**Original record: November 1, 2026.** In the single-process JSON pilot, an operation must persist before reporting success. Before this correction, a failed `db.save()` could return an HTTP error while keeping newly created, removed, or edited records in memory. Planning and prerequisite evaluation could then use student data that never reached disk.

## Affected operations

- First-time profile creation: `GET /api/student/profile`.
- Profile updates: `PUT /api/student/profile`.
- Recording a passed, failed, or absent attempt: `POST /api/student/passed-courses`.
- Replacing the list of passed courses while preserving prior failures: `POST /api/student/passed-courses/batch`.
- Removing a student's own attempt: `DELETE /api/student/passed-courses/:id`.

## Corrected behavior and limits

Keep the previous state for each operation and restore it if persistence fails. A failed deletion must also restore the previous record order. Return a generic HTTP 500 without the private file path or exception details. Supertest exercises all five operations against a synthetic datastore with injected disk failures and checks that another student's records remain unchanged.

This correction adds no university prerequisite, general-education rule, or threshold. The JSON datastore still does not provide multiprocess transactions. Recovery after an fsync failure following rename needs a separately staged backup exercise. The old server's data and connection were not changed. The [standing security policy](PERMANENT_SECURITY_POLICY_FA.md) requires testing sensitive changes at their exact commit. The [catalog restore contract](CATALOG_RESTORE_SAFETY_FA.md) separately covers administrator restore operations.
