# Scope student priorities and fail closed on invalid prerequisites

**Original record: November 1, 2026.**

`PUT /api/student/plan` validated primary offerings in the active chart, campus, and term, but a request containing only `coursePriorities` or `offeringPriorities` could previously save out-of-chart courses, unrelated fallback groups, or offerings from the wrong campus or term. `updatePlanSchema` did not bound sizes and lengths or reject duplicates. A deleted or inactive rule source or malformed compound rule in `eligibility-engine` could also be incorrectly treated as satisfied.

## Corrected contract

1. Validate array and rank-map representations of `coursePriorities` against the one active chart for that student's university, campus, degree, major, and cohort. Constrain counts, ID lengths, ranks, and duplicates in the schema.
2. Every key in `offeringPriorities` must be an active course in that chart. Every fallback must be an active group of that course, at the same campus and term. A fallback is a priority choice, not a primary selected group or official registration.
3. Apply the same rules without `selectedOfferingIds`. Out-of-scope requests get HTTP 400 before any `db.save()`.
4. A prerequisite pointing to a deleted or inactive course, invalid condition shape, or unknown operator cannot grant eligibility. A manager must correct it. An independently satisfied, valid OR branch still counts; a broken branch alone never grants eligibility.
5. An offering for an inactive catalog course cannot be selected. No general-education rule or automatic exception was added.

## Acceptance

- `tests/student-plan-exact-context-and-durability.test.ts`: out-of-chart priority; wrong campus, term, or course; inactive fallback; duplicate groups and priorities; a valid fallback; legacy map and array compatibility; no write on failure.
- `tests/eligibility-verified-policy-and-rule-scope.test.ts`: a missing prerequisite even with an override, empty GROUP, unknown operator, `null`, an OR with one valid satisfied path and one invalid source, and an inactive course.
- `bun run verify` must pass on the exact PR revision and the accepted `main` revision. If it fails, fix the problem and rerun rather than claiming acceptance verbally.

This change did not affect the current VPS connection, real data, server settings, other repositories, or unapproved general-education rules. Owner-only actions concerning public history and secret rotation remain open in the [security checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md) and [issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4).
