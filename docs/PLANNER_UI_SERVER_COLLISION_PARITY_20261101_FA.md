# Keep student conflict warnings consistent with server validation

**Original record: November 1, 2026.** The server already normalized digits, weekday spelling and times in minutes, but the student view and planner compared raw time and date strings. Persian and Latin representations could disagree, and exams with the same date but different starts could be labeled exact conflicts.

## Shared contract

- `src/domain/plan-conflicts.ts` provides the shared scheduling representation, date normalization, and minute-based detection for the API and both UI paths. Remove divergent copies from the components.
- `SchedulePlanner` uses that shared result for confirmed class overlap and exact exam-start conflicts. Exams on the same day with different or unknown start times remain a separate warning requiring review, not an automatic rejection.
- `StudentDashboard` uses the same result for its warning banner and names the relevant course and day or date. Unscheduled classes and consecutive classes that do not overlap are not confirmed conflicts.
- `tests/planner-ui-server-conflict-parity.test.tsx` checks the rendered labels against the server decision with Persian and Latin class times, same-day exams with different or equal starts, and missing class times.

This change did not add a menu or academic rule, change live data, or touch deployment or other repositories. Typecheck, Vitest, and build are required for the exact PR revision and accepted main revision.

## Announced exam ranges

The November record above predates support for published exam end times. The student planner, schedule suggestions, and both student plan save paths now apply the same rule: on the same calendar day, equal confirmed starts clash, and a later confirmed start inside an earlier declared range also clashes. Matching Jalali and Gregorian dates are compared as one day. Starting exactly at the earlier end is allowed. No duration is assumed when the earlier end is missing, and malformed ranges remain advisory. Existing plans are not rewritten; rejected edits preserve both the current plan and other students' records. This does not confirm university enrollment.

The same-day time-check advisory is shown only when the announced clocks cannot establish separation or conflict. A later exam at or after the verified end of the earlier exam stays visible in the calendar without an uncertainty warning. A missing earlier end or an unreadable start stays advisory; the server's blocking rules and export behavior are unchanged.

## Timetable recovery after a confirmed edit

The timetable keeps its last confirmed rows and print action during the follow-up analysis request. Removing another group or clearing the plan is disabled until current analysis is available. If the read fails, the dashboard clears stale analysis and offers a read-only retry; it never repeats the successful plan edit. This does not change server validation or turn a plan into an enrollment.

## Printed weekly timetable and exam calendar

The printout contains the active planner rather than dashboard navigation and onboarding. It is titled for the active view and identified as a planning aid, not a registration receipt. Public demo printouts explicitly identify synthetic data. Confirmed collision details, unresolved same-day exam pairs and incomplete report coverage remain visible without relying on ink color. If a student prints retained rows during an analysis refresh, the printout labels that interim view. This does not change the stored plan, server validation, or the ICS download.

## Export coverage and reminders

The student planner explains what it will place in the downloaded calendar: a verified start/end interval, a start-only reminder, or a date-only reminder. The explanation and the download consume the same prepared snapshot of the visible selected offerings. Multiple candidate dates and unusable dates are omitted, and the existing warning for unavailable saved groups remains distinct. No exam end is inferred.

Only an interval with two verified Tehran time instants is exported as a busy block. If the end is missing or cannot be mapped uniquely, the file preserves the verified start as a transparent reminder. If the start itself cannot be mapped uniquely, the verified day remains a transparent date reminder. This is a local calendar file, not confirmed registration or calendar synchronization. Stable event identifiers, byte folding, announced clocks, exam-conflict rules, and saved plan data are unchanged. See [RFC 5545 sections 3.6.1 and 3.8.2.7](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.6.1).
