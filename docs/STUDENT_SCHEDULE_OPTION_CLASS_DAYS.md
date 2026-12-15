# Class-day totals in student schedule options

The student's attendance cap and ranking apply only to the courses being planned from the wishlist. A previously saved class may remain in the final plan even if that course is not on the wishlist. In that case, show the distinct class days across the full resulting plan separately, before the student applies the option.

A day is counted once even if multiple classes meet on it. If a retained class does not have a verifiable interval, omit the full-plan total rather than treating missing time information as confirmed. Missing exam times alone do not change the class-day count.

This is a read-only comparison. It does not change attendance limits, resolve exam conflicts, remove saved groups, or save behind the scenes. The final plan still changes only on explicit application subject to the existing server checks. See the [guided student journey](STUDENT_GUIDED_JOURNEY_REQUIREMENTS_FA.md) for the broader workflow.

The weekly timetable and printable agenda preserve published clock digits while marking verified ranges with machine-readable
24-hour times. A reversed or partial range is not presented as a verified
slot. A valid clock range may be shown with its day explicitly unverified.
This display rule does not change eligibility, registration codes, class
conflict validation, or the official registration system.

The exact-minute grid does not artificially enlarge very short classes into
adjacent time slots. Compact class details on desktop and the standard mobile
agenda keep short entries' names and full published times available without
requiring removal permissions. This affects drawing and reading only; saved
classes and the overlap policy are unchanged.

Off-grid cards keep full course names and group details readable, even for long
labels on narrow screens. The printed exception list uses one column and keeps
each card together where page space permits. Confirmed clock ranges remain exact;
an unconfirmed day or time stays explicitly marked rather than being guessed. The printed
planner always uses dark ink regardless of the selected screen theme; warnings
remain explicit in text instead of relying on color.

## Exam end times in a proposed plan

Before confirming a suggestion, separately list classes with a usable
announced exam start but no verified end, including any saved groups that the
suggestion retains. Keep the existing missing-start and unresolved same-day
pair advisories distinct. An unknown end does not turn a verified separation
into a conflict, and it does not prevent applying an otherwise eligible
suggestion. These advisories are not a substitute for the official timetable.

## Confirmation and recovery

Applying a suggestion is an explicit write. While the response is pending,
the planner announces that it is waiting, not that the plan is saved. If the
browser cannot confirm the write, it does not claim that the old plan
survived. The plan's existing reload action can read the operation receipt
and show the latest stored groups without replaying the write. A receipt
confirms the operation was observed, not that another session could not
have changed the plan afterward.

With a production build and the same isolated Playwright runtime used by
the browser demand smoke, run
`BROWSER_QA_ROOT=/path/to/browser-runtime node scripts/browser-schedule-receipt-smoke.mjs`.
Set `BROWSER_VIEWPORT=mobile` for the narrow layout. This check uses a
disposable loopback server and loses the browser response only after the
real server commits the synthetic student's plan.
