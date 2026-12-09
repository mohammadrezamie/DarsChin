# Exact chart matching and atomic saves in the student planner

**Original record: November 1, 2026.** Scope: profile and planner APIs and academic progress calculation. This record does not establish new academic rules.

## What failed

- `PUT /api/student/plan` and `POST /api/student/plan/select` matched charts by university, major, and entry cohort and fell back to the first chart when no match was found. Campus, degree, active version, and duplicate active charts were not handled correctly.
- Offering eligibility reports filtered by term but not campus. A batch request could include an offering from another campus or two groups of the same course.
- Bulk saves could enforce the configured credit cap differently from single-group selections.
- A read of `GET /plan` wrote an empty plan to disk. `POST /plan/select` could create an empty plan before validating the requested offering.
- A disk failure could leave unsaved changes in memory for wishlists, guided steps, selected groups, or priorities.
- `calculateStudentAcademicLimits` could count credits to graduation using the first unrelated chart, or count every track's courses when the student had not chosen a track.

## Corrected contract

- Require exactly one active chart that matches the university, campus, degree, major, and entry cohort. A wrong, deleted, draft, or ambiguous chart cannot authorize selecting an offering. Return an understandable error.
- Select offerings only from the student's own campus, valid term, and evaluation. Reject inactive offerings and selecting two groups of one course.
- Bulk saves respect the existing configured credit cap. Only explicit `isExtraUnit` determines whether a course is outside that cap; do not infer it from the course name. No new general-education rule is enabled.
- `GET /plan` can display an empty initial plan without writing a record. Selecting an offering, switching to a fallback, removing an offering, and saving priorities, wishlists, and guided progress use the same single-process atomic save mechanism. If saving fails, restore the previous data exactly and return a generic HTTP 503 without leaking the private path.
- Calculate completed and remaining credits and final-term status from that one matching active chart and the courses shared by all tracks or assigned to the student's selected track. Do not invent progress or confirm final-term status when the chart is unknown.
- Keep accounts isolated. The planner does not perform official university registration.

## Acceptance

Use synthetic users, campuses, groups, charts, and tokens to cover rejecting another campus or cohort; rejecting a draft, duplicate active charts, or two groups of one course; changing to an allowed alternative group; confirming that a read or a failed selection leaves no phantom plan; rolling back changes to groups, priorities, the wishlist, and guided progress after `db.save()` fails; and ensuring plans are isolated by account.

Progress tests must exclude a chart from another campus, courses from an unselected track, and courses outside the chart. Run TypeScript, Vitest, and the build on the exact PR commit and again on the merge commit if accepted into `main`.

## Remaining boundaries

The owner must clarify and approve the scope, exceptions, and structure of Islamic Azad University's general-education rules for continuous nonmedical undergraduate degrees before enabling them. This change only aligns academic data and protects plan saves. Academic policy still depends on configuration and official university sources. A high-traffic public rollout needs separate load testing and a transactional datastore migration; the JSON database is single-process. The current server connection, credentials, and other repositories did not change.

## Archived-term protection

The current plan, selected groups, priorities, wishlist, and guided progress use the student's explicitly selected term only while it is active. If that term becomes inactive, current planner actions return a conflict and leave the stored plan and profile unchanged; they never silently move the student to another term. If no term was chosen, the existing current-term fallback considers only active terms. Archived records are not deleted or rewritten, and the student can explicitly change to an active term in the academic profile.

## Guided-step recovery

The dashboard only advances when the save response confirms the exact requested step. If the receipt is missing, mismatched, or unavailable, the dashboard keeps the last confirmed step and pauses plan changes. Retry fetches the saved plan and refreshes the analysis without submitting the step again. An explicit workspace link stays selected while progress is confirmed.

## Eligibility report identity

Dashboard analysis, post-save refresh, and hypothetical schedule previews accept a report only when its student, resolved term, and curriculum match the saved plan and current profile. A mismatched report cannot supply recommendations, limits, or actionable groups. The saved plan is retained after an analysis failure, and retry fetches analysis without repeating the save. Legacy profiles with no explicit term use the active term actually resolved by the server; a conflicting explicit term is never silently replaced.
