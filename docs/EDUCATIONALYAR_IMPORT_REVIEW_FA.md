# Historical review of Educationalyar imports against the DarsChin curriculum

> Development checkpoint on `main`, October 25, 2026. Sample academic records and instructors were synthetic. This document does not verify Islamic Azad University data or a public release. For current context, see the [documentation guide](START_HERE.md); this is not evidence of a Me'yar integration. The product direction is Me'yar, but live direct access is unverified. Keep the import contract independent of a provider. Follow [readiness issue #159](https://github.com/mohammadrezamie/DarsChin/issues/159) for current evidence.

## Distinguish three kinds of records

- **Approved curriculum:** Applies to a particular university/campus, degree, major, cohort, approved revision and allowed track. A curriculum alone does not establish that a course is offered in a given term.
- **Catalog and accepted identifiers:** Administrator-maintained current codes, approved earlier/equivalent codes, internal identifiers and official course names.
- **Candidate Educationalyar offering:** A student or extension file may provide name, code, group, instructor, time and capacity. It remains a proposal until confirmed; do not treat it as a published offering.

## Import path at the checkpoint

1. The browser sends the extension's structured JSON or CSV/TSV to `POST /api/imports/process`. The contract in `server/schemas/imports.ts` accounts for a JSON object, list or string. Express limits the request body.
2. Determine student or administrator identity from the authentication token, not file contents. A student's campus and term must match their profile.
3. A unique accepted course code and a matching standardized title are required for an initial match. An alternate code restricted by year of entry, major or track cannot be used automatically unless that context is established; otherwise it requires human review. Unknown, shared or missing codes, contradictions and title-only matches result in `NEEDS_REVIEW`.
4. Group, instructor, weekday, start/end time and capacity must come from the source record. A headered CSV/TSV distinguishes course-name and instructor-name columns, and accepts times such as `۰۹:۰۰ - ۱۱:۰۰` (09:00–11:00) and capacities written with Persian digits. Blanks are not filled. If required information is absent or invalid, no group is created by guessing values such as Saturday from 08:00 to 10:00, a capacity of 35, or a generic department instructor.
5. Remaining capacity is optional. When it is unknown, store `enrolledCountKnown: false` and show that the remaining capacity is unknown. An internal zero does not establish that nobody enrolled.
6. Only `ImportBatch` and `ImportRecord` are stored by this endpoint. It returns `requiresReview: true` and `createdOfferingsCount: 0`. It publishes no `CourseOffering`.
7. The isolated browser import demo was still on a separate PR at this checkpoint. Do not use the historical branch as evidence that `/demo/student` was already integrated and verified on main.

## Manager review roadmap: publication was disabled at the checkpoint

- Verify identifiers, entry cohort, approved curriculum and track. Compare alternate identifiers and raw source text when assessing evidence quality.
- **Catalog mapping was already implemented on main:** an administrator with `offering.manage` could record `CONFIRM_MATCH` with an existing course ID or `REJECT_MATCH` and a reason of at least ten characters. The administrator identity, date and audit entry were stored. This does not confirm the offering, time or capacity and does not publish it. Capacity review and publication were separate and inactive.
- Reconcile stable offering identifiers within `termId + campusId + courseId + groupCode` and the verified source offering identifier. If stable identity cannot be established, require review.
- Publication should have an `audit log`, revision, timestamp and a way to suspend or roll it back. Do not create duplicates by assigning a new random identifier on every import.
- One student's file is not a general source of truth for all students. Require departmental or reliable source verification and appropriate authorization.
- Do not infer cancellation merely because a group is absent from one snapshot. Align with `server/sync/reconciliation.ts` because source records can be incomplete.
- Persist only the fields needed for review and diagnostics, not unlimited raw JSON. Define retention and deletion before handling real data.

## Stability and input controls recorded on main

- On `POST /api/sync/jobs`, students can start a sync only for the campus and current term in their profile. A valid identifier for another term is not itself authorization. Appropriately authorized administrators are not subject to that particular student restriction.
- Restricted equivalent identifiers and inactive courses are not treated as confirmed matches without valid approval.
- Reading or restoring older data without `importBatches` or `importRecords` supplies empty arrays. Existing review records are not overwritten or removed.
- Replaying the final sync chunk checks its SHA-256 fingerprint. A different chunk is rejected with `409`, not accepted as a fresh request.
- The extension output does not establish a valid enrollment count. Preserve `enrolledCountKnown: false` through the student display and do not guess missing capacity.
- Batch history and record detail do not return legacy `rawJson` to the browser. The API sets `Cache-Control: private, no-store`. This does not remove existing material from disk; safe deletion and retention require separate decisions.
- The checkpoint listed tests in `tests/sync-review-staging.test.ts`, `tests/import-staging-security.test.ts`, `tests/sync-reconciliation.test.ts` and `tests/legacy-review-migration.test.ts`. The presence of tests was not proof they had passed.
- Incomplete syncs that never receive their final chunk lacked timed automatic cleanup. Multi-instance deployment required a separate transactional database.

## Current manual CSV and TSV behavior

For a headered file, use explicit labels such as `course code`, `course name`,
`group`, `instructor`, `day`, `start time`, `end time`, and `capacity`.
The parser recognizes whole-column names in English or Persian, with a course
code or name heading and at least one other recognized heading. It rejects a
file that names the same recognized field twice, rather than picking a column.
Unrecognized columns in a recognized header are ignored. A positional file
without headings keeps its first data row and any empty leading field; use
the order code, name, group, instructor, day, time range, capacity, remaining
capacity. A single missing identity is not inferred. Files still enter the
review queue, and no offering is published by this import.

## Current sync timetable boundary

The current sync reconciliation can represent exactly one weekly meeting per
offering. A nonempty original schedule cell must identify one complete weekday
and one valid forward time range; it takes precedence over extension-generated
weekday and time hints. More than one weekday or time range, and malformed or
incomplete original text, fail the entire finalization without staging a partial
offering. If the original cell is absent, exact structured weekday, start, and
end fields may be used. This does not certify the source as official, add
multi-session support, alter existing offerings, or change authorization.

## Exam date evidence in the student planner

Preserve the original source exam field. The student calendar and conflict checks
must not choose the first of several date-shaped values or treat inconsistent
date separators as a verified date. The calendar lists multi-date records for
review and leaves them out of the calendar download. A single valid date with
unverified clocks still produces a transparent date-only reminder, not a timed
event. No staged input or published course offering is rewritten.

## Historical implementation status

| Flow | Evidence at this checkpoint |
| --- | --- |
| Validate records and suggest initial mappings with a manual review row | Committed to main; test and validation still pending. |
| Show batches and record details to a manager on mobile | Committed to main; test and validation still pending. |
| Store proposals without writing to the primary offering catalog | Committed to main; test and validation still pending. |
| Confirm or reject a course mapping with a reason and audit record | In the main API, without offering publication; isolated demo still in a separate PR. |
| Publish after human review | Not implemented and intentionally disabled. |
| Definitively link an instructor to a unique identifier | Not implemented. |
| Support changing versions of the Educationalyar extension workflow | Requires tests with a verified export. |
| Connect the Vercel frontend to a production API and durable database | Not done at the checkpoint. |

## Required QA scenarios at the checkpoint

- Valid code, matching title, actual group and valid time: an initial match, not publication.
- Shared, unknown, contradictory or empty code: manual review.
- Invalid weekday, malformed time, negative capacity or duplicate group: manual review.
- Unknown remaining capacity: show that it is unknown, not an invented number.
- Student file for another campus or term: rejection by the real API.
- Save a batch, restart the server, recover the history, and preserve privacy.
- Do not replace real authorization/API tests with the isolated demo, which still had no accepted main path at the checkpoint.
- Before deployment, require `npm test`, `npm run lint`, `npm run build`, session security, durable imported records and mobile browser checks against the exact main commit.
- Retry of the final sync chunk requires the identical SHA-256 fingerprint and must not create duplicates.
- Pending raw chunks are retained in the snapshot store until completion. A timed cleanup policy still needed design and implementation.

This report complements [Architecture](ARCHITECTURE.md) and [Academic rules intake](ACADEMIC_RULES_INTAKE_FA.md). The broader academic-policy research was still tracked in a separate research PR.

## Preserve delimited text at the authenticated API boundary

Validate the raw text's size and reject a whitespace-only upload without
trimming the submitted payload. In a headerless TSV, a leading tab is the
first, empty course-code cell. Removing it changes the identity of the row
and shifts the group, instructor and time into different columns. The
first row remains a review record with its exact fields and no guessed code;
quoted delimiters, line breaks and later rows still use the same parser.
JSON imports continue to use their existing object/array contract. These
imports only stage review data. They do not update a student plan, create
official offerings, or submit anything to Me'yar.

## Recover an import whose response was lost

The student dialog keeps its submitted upload and a random operation identifier
for the current signed-in workspace. The initial request captures the verified
term and campus; any repeat uses those same values and cannot silently move an
upload to the new term if the profile changed. If a reply is unavailable or does not
match the operation, it offers a read-only check of the signed-in uploader's
review queue. It never automatically submits the payload a second time. A
failed or inconsistent read does not show success or permit resending. If a
fresh read does not observe the upload, the student can explicitly send the
same captured payload with the same identifier. If an earlier submission
already committed, the server refuses a duplicate without changing the saved
batch. Legacy extension submissions without an operation ID still work.

The signed-in owner and operation bind the batch key; a different account
cannot use observation to see that batch. The observation strips legacy raw
source data and is not cached. Within the single-process JSON store, batch and
rows become visible together. A failure before replacement keeps the old
snapshot; a late directory flush failure returns unconfirmed and retains the
candidate visible on disk. A later successful observation confirms visible
review data, not filesystem durability, publication, enrollment, or a Me'yar
integration. Closing the dialog retains current tracking in the same workspace;
page reload does not. Abandoning tracking never deletes a previously staged
batch.

## Offering identity and mapping-review persistence

An offering referenced by a current or historical saved student plan (selected group or priority list) cannot be hard-deleted or silently reassigned to another term, campus, course or group code. Timetable/instructor correction and explicit deactivation remain available; the student's stored choices are not silently rewritten. Create a new offering when its identity changes. All three live offering mutations and mapping-review decisions now share the visible-replacement persistence contract: roll back only before file replacement, retain visible changes after an uncertain directory flush, return a sanitized 503 and require a fresh read before retrying. Mapping review and its audit event are one synchronous mutation; it never publishes an offering. Manual offering create has no operation ID and is not safe to blindly replay after an uncertain response. Coercive boolean/null numeric and invalid flag inputs are rejected. The isolated browser demo's historical plan-cleanup behavior is unchanged and is not evidence of this live server guard. Six synthetic regressions; no live data or production operation. No new role or academic rule.

The synthetic demo now shares the saved-group identity guard and retains unavailable saved choices until explicitly removed, including priority-only references. It no longer silently cleans the saved plan on reads or catalogue edits. Its storage and authorization remain demo-only; this is behavioral parity for group-reference protection, not full backend parity.
