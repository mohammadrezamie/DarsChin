# Exact student curriculum and future-course significance

November 1, 2026.

## Problem and scope

When university, major and cohort matching failed, evaluation could fall back to the first chart. Campus, degree and draft status were not part of the initial check. That could apply a different student's chart. Offerings were filtered only by term, not campus, and recommendations assumed semester three even when the profile did not provide it.

## Corrected behavior

- Require exactly one active chart matching university, campus, degree, major and cohort. No match prompts a profile/chart correction; competing active charts require the valid version to be resolved. Never choose the first record or use a draft.
- Evaluate only offerings for the student's own campus and valid term. Do not substitute a fixed synthetic term for invalid data.
- Protect private evaluation results with `Cache-Control: no-store`.
- Measure significance over prerequisite paths across the full chart while excluding confirmed passed courses from the future-course count. Failed, absent, or below-pass grades are not completed courses.
- Do not infer the student's semester without valid information. Ranking is analytic guidance, not university registration permission.

## Acceptance and boundaries

Use HTTP tests with synthetic accounts to cover other cohorts, wrong campus or degree, drafts, competing active charts, other-campus offerings, and invalid terms. Independently test dependencies across the path to graduation, exclusion of passed courses from their impact, and lack of an assumed semester.

No new Islamic Azad University general-education rules for continuous nonmedical undergraduate degrees apply without explicit owner clarification and approval. This change only addresses correct chart matching and existing analytic indicators. The actual standards and chart content still require academic verification.

## Active curriculum paths in recommendations

Recommendation rankings use prerequisite paths through active catalog courses and active assignments in the selected curriculum. An inactive course or assignment does not count toward priority and does not connect the recommendation to later courses through a stale rule. Fully active paths and the treatment of previously passed courses are unchanged. This corrects recommendation evidence only; it does not change eligibility, academic rules, or official registration.

## An active term is required for eligibility and planning

Eligibility reports and the current planner resolve the same active term. An explicitly selected missing or archived term does not generate an offering report and never silently falls back to another term. If the student has no explicit term, both flows look only for a term that is current and active. This does not change recommendation ranking, academic rules, or official registration.
