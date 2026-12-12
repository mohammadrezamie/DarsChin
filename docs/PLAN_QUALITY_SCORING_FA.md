# Registration schedule quality: attendance days and instructors

**Owner decisions [OWN-029 and OWN-030](OWNER_DECISIONS_FA.md).** Implementation: `src/domain/schedule-quality.ts`, UI: `src/components/ScheduleQualityPanel.tsx`, tests: `tests/schedule-quality.test.tsx`.

## Attendance-day compactness (0–100)

For the **same selected courses**, examine all groups with valid time data and `AVAILABLE/canSelect/isEligible` status. Select one primary group per course. The search excludes combinations with confirmed class or exam overlaps; an unverified exam time is not proof of separation. Obtain the fewest and most attendance days, `minDays` and `maxDays`, from the valid combinations.

If `maxDays > minDays`:

`score = round(100 * (maxDays - selectedDays) / (maxDays - minDays))`.

If only one day count is possible, a valid schedule at that count scores 100 because those courses and groups cannot be arranged more compactly. Zero means the largest attendance-day count among the alternatives found, not a measure of the student's performance.

Incomplete day or time data, ambiguous eligibility, duplicate groups, or conflicts make the score **unknown**, not zero. To keep the browser responsive, the search limits nodes and options. When the search is incomplete, it must not claim an exact minimum, maximum, or score. A suggestion found by a bounded search may be approximate and is labeled accordingly. Applying alternative groups requires server validation and one atomic plan save.

**Model limitation at the time of this record:** Each `CourseEligibilityResult` represents one class day and interval. A course with multiple weekly meetings needs a multi-session model; until then the score describes the known session, not the complete timetable. The recorded implementation also detected equal exam date/time strings. Official exam and registration confirmation remained the responsibility of Educationalyar.

## Selected instructors (0–100) and data coverage

For each instructor, averages apply **only to that course**. Four aspects are scored from 1 to 5: teaching, organization, fairness of assessment, and responsiveness to students. A course/instructor pair requires at least **three distinct published votes**. If a course has at least two rated alternatives with different averages, score the selected instructor relative to that course's observed minimum and maximum:

`teacherScore = round(100 * (teacherAvg - courseMin) / (courseMax - courseMin))`.

If the alternatives cannot be differentiated, use the absolute score `round(100 * (teacherAvg - 1) / 4)` for a validly rated instructor. The overall result weights courses with data equally rather than weighting individual votes, so highly enrolled courses do not dominate. Show coverage (courses with rating data divided by all selected courses) and vote counts. Missing ratings and fewer than three votes never count as zero. Suggesting replacements for the best available instructors requires published data for **every** course and a feasible combination without timetable conflicts.

**Demo versus real data:** `/api/demo/teacher-ratings` provides synthetic demo ratings only. The real page shows no data until verification, abuse controls, privacy requirements, and instructor identity verification are in place. Synthetic scores do not rank real instructors. Public rating is not in scope before approval of its security gate.

## Applying a suggestion

`SchedulePlanner` presents the suggestion, and `StudentDashboard` saves the proposed combination together. `PUT /api/student/plan` with `qualitySuggestion: true` must preserve the previous set of courses, validate groups for the same term and verify times and conflicts before saving. API failure must leave the previous plan intact. The UI refreshes academic guidance after the save. Group choice and final registration remain under the student's control.

## Acceptance

Cover 0/50/100 against valid combination ranges; overlaps and missing times; fewer than three votes; rating isolation across courses; no fake ratings in the real view; atomic application and rejection of altered requests by the server; and 320/390/430 px in light and dark modes. These are acceptance criteria, not claims that unrun tests passed.

**Historical status:** Draft [#37](https://github.com/mohammadrezamie/DarsChin/pull/37) held the source; the local gate for its final SHA had not yet run.

## Malformed exam dates in the student planner

An exam date is not a valid comparison key if it has a three-digit day, is joined to another field, or has a month or day outside the basic range. For example, the planner does not truncate day 211 to 21 and reject a schedule on that basis. A malformed date does not mean there is no conflict; confirm the date against an authoritative source. This checks format and basic ranges, not calendar type or leap years. Valid exams on the same day still produce a warning, and a confirmed identical start time still blocks the schedule. Regression coverage exercises both the shared conflict engine and the real plan-save endpoint in a local test.

## Confirmed local exam windows

The planner and plan-save API compare verified exam windows on the same calendar day, including equivalent Jalali and Gregorian dates. The same start is a confirmed conflict. Different starts also conflict when the later start falls before the earlier announced end; a start at that end is adjacent, not overlapping. If the earlier end is missing, two different starts cannot confirm separation. Date-only entries and invalid or reversed intervals remain eligible for a same-day review, never a hard conflict by inference.

The clock is local. For example, `1405-10-21T09:00:00` expresses a local start, while zoned timestamps, nonzero seconds, and extra qualifiers are not inferred to be verified minute-level times. A valid announced same-day range is displayed in the student calendar. A calendar download includes its end only when both clocks resolve to unique, chronological Tehran instants; it never invents a duration. The manual add-group dialog uses the same class and exam conflict checks.

The proposed schedule's confirmation control describes unresolved timing in both proposed sections and retained groups, including any same-day exam review. A retained overlap is labeled as an exam-time conflict rather than asserting both exams start at the same time. Confirmation remains explicit, server-validated, and separate from official registration.

## Validating the group report

The student workspace uses group IDs to match saved and proposed sections. A
report with missing or duplicate group identities is not applied, even after
a successful HTTP response. Pending proposals cannot be applied to that
report. The last confirmed server plan remains unchanged; retry fetches the
analysis again without repeating a save.

## Empty smart-scheduler results

When all explored combinations fail, the student sees guidance tied to the currently available groups and chosen day cap. Raising the cap is suggested only when a higher setting exists. At the maximum, the action is to review alternative groups or the chosen courses. If the bounded search was truncated rather than exhausted, the interface says that other options might exist. No option is applied or saved automatically.

A confirmed overlap between two saved groups outside the current wishlist cannot be fixed by choosing different wishlist groups. The smart planner identifies those retained courses and withholds suggestions that could not be saved until the overlap is resolved. An unverified time is not a confirmed overlap, and a group being replaced within the wishlist is not considered retained. The attendance cap still applies only to the wishlist. Students can set a strict cap of one through five days; three remains the default.

When a saved group does not appear in the current evaluation, its course and ability to stay cannot be verified. The planner withholds complete suggestions, asks the student to review the current offerings and saved plan, and does not remove any group. It separately identifies courses with multiple retained groups because a whole-plan save permits only one group per course. Existing groups of a course being replaced within the wishlist are not counted as retained.

The scheduler also withholds a suggestion that would retain a group the current academic report marks as already passed, outside the active curriculum, or requiring data review. It names the saved group and the reason without editing the saved plan. A group being replaced in the wishlist is not retained. The whole-plan API remains authoritative for prerequisite or corequisite conditions that might change when proposed courses are included.

### Classes outside the timetable grid

The weekly grid covers 07:00–20:00. Its off-grid list distinguishes known times outside that range from incomplete or invalid time ranges and unknown weekdays. It does not show invalid ranges as confirmed clock times. These entries stay in the saved plan and print view, and conflict validation is unchanged.

## Bounded search work

The planner indexes selectable sections by course once and scores a proposed
insertion using its nearest same-day class neighbors. It reuses the same
time-conflict predicate and stable ranking keys. This changes neither the
beam width and its approximation indicator nor the rules for applying a proposal.


## Refresh the confirmed plan after applying a suggestion

Applying a suggestion still makes one server-validated plan write. The
workspace retains the current option and attendance preference while fresh
eligibility data is read. If that read fails, outdated options are not
actionable. Retrying reads the confirmed plan's eligibility again in place;
it does not replay the plan write.

A manual primary-section change uses the same in-place refresh after the
server confirms the write. It keeps the registration workspace and attendance
preference open, and read recovery does not submit the primary choice again.

Clearing a plan still requires explicit confirmation and one successful plan
write. It clears the selected groups and priorities, but not the wishlist.
The chosen timetable or exam view remains open while the empty plan is
rechecked. If the clear trigger disappears, focus returns to the
planner region. An unavailable analysis can be retried without clearing again.
