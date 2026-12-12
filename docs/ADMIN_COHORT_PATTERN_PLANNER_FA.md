# Department cohort timetable planner

Recorded on 5 Azar 1405. Owner decision OWN-COHORT-PATTERN-022; proposed P0. The independent solver and tests were on the development branch at recording time. UI, API and acceptance remained incomplete. Track implementation in [issue #138](https://github.com/mohammadrezamie/DarsChin/issues/138).

## Goal and separation from personal planning

A department manager should be able to define or select required courses from a valid curriculum chart, add potential times and groups, and generate one or more complete, conflict-free timetable patterns with minimal physical attendance days. This is a recommended cohort timetable, not a personal plan, an automatic chart update, or official registration in Me'yar. Later cohorts can be considered separately.

The reviewed main commit `ae2cce4bf7b75ebbf4675d27344e3f5847a0d774` had a personal planner in `src/domain/smart-schedule.ts` and `SmartScheduleBuilder.tsx`. Its bounded weighted search, two-to-five-day cap, and one session per offering did not prove a global minimum for a cohort. Existing academic scope and clash machinery can be reused where appropriate, but the reviewed tree did not yet contain the separate workbench.

## Proposed manager flow

1. Explicitly choose university, campus, degree, major, cohort, chart version, term, and track where applicable. Do not guess missing selections.
2. Select all required courses from the allowed chart/catalog, available groups, and proposed times. Clearly distinguish hypotheses from confirmed offerings. A copied pattern is a draft and must be fully revalidated.
3. For each course record group, instructor, capacity if known, all physical/online sessions, and exam timing when published. Allow locking fixed choices.
4. Calculate and display the weekly pattern, physical days, all teaching days including online, total gaps, credits, and completeness.
5. Present ranked valid alternatives; allow manual editing, locking, and recalculation. If no complete pattern is found, explain the conflicting courses or limiting constraints rather than silently dropping a required course.
6. Save a draft and preview it for human review. Only if authorized, optionally publish a versioned pattern for that cohort. Never overwrite students' plans.

## Constraints and optimization

- Select one complete group per required course. A group's required companion sessions all count; mutually exclusive groups are not combined.
- Evaluate all overlapping physical and online sessions. Adjacent intervals do not overlap under the current contract; travel or setup time would be a configurable constraint only if approved.
- Identical exam start times on the same day are confirmed conflicts. Different starts on that day prompt a warning if reliable lengths are unavailable. Check every valid session and exam interval. Incomplete information never establishes verified absence of conflicts.
- First minimize physical attendance days. For ties, fewer teaching days and smaller gaps are proposed; final policy and configurable ranking require owner acceptance. Count online days independently; unknown mode weakens the physical-day result.
- Unlike the personal planner, test one-day arrangements when feasible. The manager sets allowed days.
- Search by increasing day count or use bounded exact search. Claim a proven minimum only after every lower count is ruled out. A cutoff returns the best observed approximate answer, not proof of impossibility.
- Multiple patterns cannot spend shared capacity twice. Unknown capacity is not a reservation. Cohort allocation, quota, and shared-capacity policy need separate owner decisions.

## Proposed architecture and safety

Keep the pure solver independent of React and student accounts. Inputs are allowed groups and timing constraints. Outputs carry choices, impossibility evidence, or search limits. Reuse normalization in `plan-conflicts.ts` and `curriculum-scope.ts` after generalizing multi-session handling. Do not change student rules or data compatibility without approval.

The proposed versioned pattern stores exact chart/cohort/term scope, draft/published/archived state, group options and provenance, locks, validation result, and last-check timestamp. Revalidate after groups, capacity, or chart change. Enforce server-side roles and scope; students may only see authorized published patterns. Make writes atomic, manage concurrent edits via versions, audit, and test rollback after disk errors. Do not use student identity data to generate patterns or send automatic requests to Me'yar.

## Phases and acceptance

| Phase | Deliverable |
| --- | --- |
| P0 | Input and constraint model; tested pure solver, approved multi-session design, complete course set, proven or approximate minimum labeled correctly |
| P0 | Persian RTL manager workflow: choose chart/cohort, configure groups and locks, preview weekly schedule, and edit manually |
| P1 | Versioned persistence and scoped optional publication, revalidation, authorized student display, durability tests |
| P1 | Multiple patterns and shared capacity without multiple allocation; allocation rules follow owner decision |

Synthetic cases: prefer a feasible one-day schedule to two days, reject physical/online overlaps, tolerate back-to-back sessions, mark missing times uncertain, reject identical exam starts, consider alternatives and second-day sessions, distinguish a bounded no-result from a proven impossibility, reject scope changes, removed groups, and modified requests. Require exact-commit quality gates and mobile/desktop browser checks in both themes before merging implementation.

**Historical PR boundary:** requirements, proposed architecture, and initial pure solver only; no UI or API, permission or academic rule change, data, server, or deployment work.

## Initial solver checkpoint

`src/domain/cohort-pattern.ts` and `tests/cohort-pattern.test.ts` were on the branch. The pure solver bounds search, preserves every course, chooses one complete group per course, honors locked groups, models multiple physical and online sessions, checks known class/exam conflicts, and compares attendance days, teaching days, and gaps lexicographically. Optimality applies only to supplied verified constraints. Missing exam information gives a separate warning. Approximate and undetermined are separate from impossible. Seven tests had been written but their execution was not yet confirmed at the time. The internal input was not a public API contract; validation, source and calendar verification, capacity, scope, persistence, and UI remained open. The student planner was unchanged.

## Confirmed exam overlap with a partial timetable

The cohort planner flags an exam whose start falls inside another exam's confirmed interval on the same day. The later exam's end time is not needed to prove that conflict. A start exactly at the earlier exam's end does not overlap. If the earlier exam's end is unknown, the planner does not guess whether it overlaps; it still marks the exam information incomplete. Identical starts on the same day remain a confirmed conflict. This change is limited to the department's cohort planner; the student planner and academic rules are unchanged.

## Calendar parity for cohort timetable research

The pure solver validates the structured exam date separately from its clock fields. It compares recognized Jalali and Gregorian dates on the same calendar day, including Persian and Arabic-Indic digits. Invalid dates, unsupported years and appended clock or status text are rejected rather than counted as verified. Exact overlap, adjacent time slots, and unknown ends retain the existing policy. Physical and online sessions use the shared accepted weekday spellings. This is a solver-only qualification; no manager screen, API, official timetable publication or student-plan change is included.

## Bounded exact cohort search

The cohort solver tracks used physical and teaching days without re-sorting partial timetables. For each remaining course it includes only the days shared by all allowed groups in the optimistic bound. A branch that cannot improve the best complete result is skipped; partial gaps are never used as a bound because later sessions can fill them. Reaching the exploration budget is reported as a cutoff only if an unexamined branch could still matter. The existing stable group tie-break, conflict policy and exam-completeness warning remain. The tests compare the answer with an independent exhaustive reference and check both a provable one-day layout and a genuinely undecided cutoff. No panel, API or official schedule is changed.

## Proposal input integrity

The internal solver returns an explicit invalid result for malformed course, group, session or exam records without starting its search. Course and group identities must be nonempty and unique in their existing scopes. A lock must identify an exact supplied group. Under a lock, excluded alternatives still need valid identities, but only the locked timetable is an allowed constraint. A valid course with no options establishes impossibility only after all allowed input is validated; reversing course order does not hide a malformed timetable. An explicit unknown exam or an omitted exam end is still uncertain, not invalid or conflict-free. Tests cover malformed shapes, valid no-option cases and locked alternatives in addition to the exhaustive search oracle. The solver has no manager workflow or public API caller; no import, permission, enrollment, or publication behavior changes.
