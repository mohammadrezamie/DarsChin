# Cohort-specific chart cloning and demand surveys

**Original delivery record: November 6, 2026 (15 Aban 1405).** The owner prioritized creating separate charts by major, degree, and entry cohort and running demand surveys in that same scope with functional department-manager tools. This note preserves the dated implementation, not a claim that the full release roadmap is complete.

## Clone a chart version into a different cohort

- `POST /api/curriculum/:id/clone` requires `curriculum.manage`. It accepts `entryYearId`, `version`, `name`, and optional `copyRules`. The target must be a different cohort within the same university, campus, degree, and major; use the five-step creation form to start a chart for another major or degree. This prevents accidental transfer of unrelated rules.
- The result is a draft only. Course assignments, tracks, and suggested terms are copied with new row IDs. If a manager opts to copy prerequisite or corequisite rules, they receive new IDs and a new `curriculumId`; a valid scoped `entryYearId` is remapped to the destination cohort.
- Validate the active academic scope, destination cohort, courses, and tracks, reject duplicate versions and incompatible rules, and check for prerequisite cycles. Save the chart, assignments, rules, and audit entry as one operation with rollback.
- Never copy student records, actual term offerings, demands, survey responses, permissions, or guessed rules. No clone is active, even if its source was. A manager must review the destination courses and rules before publishing the new chart.

## Create a demand survey in the correct academic scope

- Choose university, campus, degree, major, cohort, chart version, and track in order rather than defaulting to the first chart. Only non-archived charts within the manager's permissions are shown. The server still enforces permissions and scope.
- In this delivery, each survey belonged to exactly one `curriculumId` and one `entryYearId`. For multiple cohorts, create separate forms; their results are not merged. This describes the dated workflow rather than resolving the later multi-cohort roadmap.
- List unique, active course assignments for the selected chart and track. Support select-all, clear, name or code search, and a per-course `recommendedMinimumByCourse`. The API allows up to 100 selected courses.
- Saving requires a valid loaded chart, explicitly chosen version, target term, and valid courses. Show API errors instead of claiming success.

## Export aggregate data without student identifiers

- `GET /api/demand/surveys/:id/summary.csv` requires scoped `demand.manage` or verified root owner access. Per course, it exports demand count, proposed minimum, remaining gap, and the number of students who self-reported final-term status. It does not contain student names or numbers.
- Protect course names and codes from spreadsheet formulas and preserve CSV row structure.
- Student-identifying export requires `demand.export` or verified root owner access. The aggregate export is separately available from the department manager UI.

## Items left open

Faculty was not a separate entity in this schema; do not introduce new relationships without a migration design and a review of existing charts. Term-by-term graduation planning, an authoritative teacher-ranking source, advanced versioning, and scheduled demand publication remained separate work. Do not establish Islamic Azad University's general-education rules for continuous nonmedical undergraduate degrees without detailed scope and owner approval.

This batch did not deploy a server, change the landing page, remove the demo, access other projects, or alter real data. Demo pages are temporary review tools.

## Acceptance and rollback

1. Clone a multi-course chart with relations to another cohort and verify independent chart, course-assignment, and rule IDs.
2. Reject duplicate clones, invalid tracks or rules, invalid destination cohorts, and attempted cloning by a student; roll back fully if saving fails.
3. Use separate charts for cohorts 1403 and 1404 of one major. Verify common and track-specific course selection, inactive or duplicate rows, and distinct minimums.
4. Verify scoped aggregate exports contain protected course-level CSV data only and no student identifiers.
5. Run TypeScript, Vitest, and build checks on the exact PR revision and accepted main revision. Real mobile/browser behavior and any published release require separate verification.

Reverting the PR changes code only. Clones already created in production are independent data; any removal or archival requires a manager decision and reference checks.

**Later owner decision, 6 Azar 1405 (November 27, 2026):** Keep the Ministry-approved reference, the university's operational chart, and an optional suggested study plan separate. See [the curriculum source and import design](MINISTRY_CURRICULUM_SOURCE_AND_IMPORT_FA.md). Samples were received for initial review, not for import. Do not import a new official chart before confirming its regulatory scope and checking rows against the source. When cloning, preserve the campus details and old version's rules.
