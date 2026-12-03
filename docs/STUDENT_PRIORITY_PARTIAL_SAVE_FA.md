# Save student priorities without rewriting the plan

**Original record: 1405/08/11 (November 2, 2026).**

Reordering courses or fallback groups previously sent the entire plan to the server again. A group that had filled up since selection could cause the server to reject a completely unrelated priority change. Priorities for courses still awaiting an instructor could also disappear.

## Corrected save behavior

- When reordering courses, submit only `coursePriorities`. When adding, removing, or reordering fallback groups, submit only `offeringPriorities`.
- Promoting a different primary instructor changes the selected offering. Submit both `selectedOfferingIds` and `offeringPriorities` and retain all server eligibility, prerequisite, credit-limit, and conflict checks.
- The current queue contains only courses with an instructor selected. Preserve priorities for courses still awaiting one, along with existing priorities, without duplicates.
- Explicitly clearing the plan sends all three fields as empty arrays or a map, as appropriate.
- If a primary instructor's group is no longer eligible, show a warning rather than a green confirmation.

## Acceptance and boundaries

Test the API with a group that fills after selection, verify unassigned course priorities are retained, and run TypeScript, Vitest, and the build for the exact PR commit. Mobile browser testing, Pages deployment, and production readiness remain separate. This change does not alter the API contract, database, general-education rules, VPS, landing page, or temporary demo.
