# Keep the registration queue scoped to active course selections

**Owner record, November 2, 2026. Historical status:** PR change without an automatic release at the time.

## Behavior

1. A selected course is one on the student's current course selection list. If the student removes it while its group remains in the previous plan, exclude that group from the **active registration and quick-copy queue** without deleting its saved history. Retain the existing stale-selection warning.
2. When a selected course has no primary instructor yet, guide the student to choose one before building the queue. Do not tell them that no course is selected.
3. Display alternative instructors in an expandable section **within the same queue row**. An eligible alternative can become primary there. Inactive, ineligible, or review-required groups show their reason but cannot be promoted. The server validates the final decision against the student's own chart and circumstances.
4. Present Persian equivalents of the `HIGH/MEDIUM/LOW` technical labels in suggestions. This does not change scoring or engine criteria.

## Acceptance and rollback

- Two selected courses with one chosen group produce one group row plus guidance for the course without a primary instructor.
- Removing a course without clearing its previous group excludes that group from quick copy while keeping the stale-selection warning.
- Eligible alternatives can be promoted through the plan API; the control is disabled during saving.
- Ineligible alternatives have a disabled action and a visible reason.
- Run TypeScript, Vitest, and the production build on the exact commit, then review the mobile and desktop pages. Code tests are not browser visual acceptance.
- Roll back by reverting the PR. The historical change did not modify the database, roles, academic rules, shared server, or deployment behavior. The temporary demo remained active at the time of the record.

## Bulk group-code handoff

The offerings list requires exactly one current coded result for every saved group before enabling bulk copy. Duplicate result rows cannot stand in for a missing group, and copy follows the saved selection order. The control copies text only; it does not name or suggest an integration with a specific portal, submit registration, or change the saved plan. This follows the provider-neutral copy rule in [OWN-LANDING-024](LANDING_STUDENT_JOURNEY_REDESIGN_FA.md).
