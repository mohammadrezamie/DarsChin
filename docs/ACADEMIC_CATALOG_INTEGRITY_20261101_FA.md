# Academic catalog integrity: universities, campuses, terms, and courses

**Original record: November 1, 2026.** Audience: developers and system administrators. These safeguards protect existing records; they do not establish academic or general-education rules.

## What failed

- Create and edit routes sent some unvalidated values straight to `trim()` or `Number()`. Courses could therefore have `NaN` credits, and terms could have arbitrary numbers.
- Failed `db.save()` calls could leave partial creates, edits, or deletions in memory and affect chart, prerequisite, and student-plan calculations.
- Campus deletion did not account for related charts, student profiles, or offerings.
- Course deletion checked only the target of prerequisite rules. Deleting a course used within a nested prerequisite expression could break the existing rule.
- Student track interests, duplicate codes and terms, and transferring referenced campuses to another university were insufficiently protected.

## Safeguards

1. **One logical write in the single-process JSON datastore.** Creating, editing, or deleting a province, university, campus, degree, major, track, entry year, term, or course uses the shared `writeCatalog` helper. Validate first, then save once with `db.save()`. If the save fails, restore a snapshot of all affected in-memory collections and return a generic HTTP 503.
2. **Validate fields and reject duplicates.** Check title, code, and string length, require a four-digit whole year and term number 1, 2, or 3, require finite course credits in range with practical credits no higher than total credits, recognize the category, and accept only a Boolean for `isExtraUnit`. Reject duplicate codes.
3. **Protect references.** Deactivate a referenced university or a campus with a chart, profile, offering, demand survey, or sync job rather than permanently deleting it. Moving a referenced campus to another university requires an approved migration. Do not delete a track recorded in a student's `desiredTrackIds`.
4. **Protect nested prerequisites.** Reject deleting a course used as a rule target or anywhere in a prerequisite/corequisite expression, or referenced by a chart, transcript, or course-matching queue. This adds no academic rule.
5. **Do not infer exceptions from names.** Store `isExtraUnit` on course creation only if explicitly supplied. Course names do not establish an exception.

## Acceptance and operational limits

`tests/academic-catalog-atomic-integrity.test.ts` uses Supertest and synthetic data for invalid and duplicate inputs; creating and editing `isExtraUnit`; disk failure and rollback; protecting nested-rule source courses; safe deactivation and rejection of moving referenced campuses; track-interest protection; and preserving exactly one current term across rollback. Existing CRUD tests and `bun run verify` must pass on the PR revision and accepted main revision.

JSON is not a multiprocess transactional database. Real data archival, data-model migration, and record cleanup need separate plans and authorization from the environment owner. The existing VPS connection and other projects were not changed. See the [standing security policy](PERMANENT_SECURITY_POLICY_FA.md) and [owner security checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md).

## Campus-type compatibility

The management form uses `PROVINCE_UNIT`, `COMPREHENSIVE_INDEPENDENT`, and `INTERNATIONAL`. The shared `UnitType` and API validation were aligned with those form options; keep `INDEPENDENT_UNIT` and `SPECIAL_UNIT` for existing data. This only aligns types and validation, without adding menus or regulations.
