# Verified student prerequisites and schedule-conflict checks

**Original delivery: November 1, 2026.** This is a dated implementation record, not a new academic rule or official registration decision.

## Problems found

- The desktop and mobile planner flagged conflicts locally, but `PUT /api/student/plan` and `POST /api/student/plan/select` could still save those groups. The readiness queue could therefore represent an infeasible schedule as ready.
- For each requirement, `src/domain/eligibility-engine.ts` calculated final-term status using a fixed 24-credit assumption and fixed settings without reliably scoping the chart and cohort. It could incorrectly waive a prerequisite without approval.
- Rules for a different major or cohort and inactive course assignments could leak into evaluation. Student prerequisite details were also being printed through `console.log`.

## Corrected contract

1. The pure `detectPlanConflicts` helper in `src/domain/plan-conflicts.ts` compares the actual selected groups for class overlap and equal exam start times. It normalizes Persian, Arabic, and Latin digits and weekday spelling differences such as Tuesday with or without a zero-width joiner.
2. On bulk save, selection, or group replacement, overlapping classes for different courses on the same day or exams on the same date with exactly the same start return HTTP 409 and identify the conflicting groups. Rejected changes or selection of a group not in the plan do not create an empty record. A valid nonconflicting alternative can still be saved.
3. Exams on the same date with different start times, exams without a start time, and missing or invalid schedule data are not confirmed conflicts. Show incomplete or uncertain data separately. This check prevents known conflicts, not official enrollment.
4. Never infer the final-term prerequisite exception from a default or hard-coded value. It applies only with explicit `isFinalSemesterOverride === true` from the manager and the corresponding option enabled in existing academic policy. Otherwise the requirements remain in effect. Exclude another cohort's or major's chart and rules and inactive chart assignments. Do not log prerequisite details.
5. The recorded coverage in `tests/plan-conflicts.test.ts`, `tests/student-schedule-collisions-api.test.ts`, and `tests/eligibility-verified-policy-and-rule-scope.test.ts` includes Persian times, adjacent intervals, class overlaps, same-start exams, incomplete thesis exam data, direct API submissions, fallback groups and false final-term exceptions.

## Boundaries

The recorded student schema `dayOfWeek/startTime/endTime` represents one meeting; a multi-meeting structure requires separate design and approval. The check uses known exam starts and does not invent exam duration. General-education rules for continuous nonmedical undergraduate degrees at Islamic Azad University remain inactive without an accurate policy description and owner approval.

This work did not touch live student data, another repository, the existing server connection, or deployment. Run `bun run verify` for the exact PR revision and accepted main revision. See the [matching browser behavior](PLANNER_UI_SERVER_COLLISION_PARITY_20261101_FA.md).
