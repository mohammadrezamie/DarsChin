# Ambiguous saved primary group recovery

A legacy plan may contain two distinct selected groups for one course. The teacher step, journey progress, and manual Me'yar queue must not infer a primary from array order. A duplicate occurrence of the same offering ID is not a second group.

For an ambiguous course:
- It does not count as a confirmed primary.
- The queue displays neither a guessed offering code nor a guessed group.
- Copy and checklist actions remain unavailable; old marks for that course are discarded even if another offering is temporarily missing from the eligibility report.
- Unrelated courses remain usable. A dependent corequisite remains locked until the ambiguous course is explicitly resolved and marked.
- The weekly view keeps every saved group for read-only inspection and clearly warns when the primary is unresolved.

The student can return directly to the teacher step for the affected course. One explicit eligible selection replaces only that course's saved group IDs; all displaced groups remain ordered fallbacks. Unknown saved IDs, unrelated selected groups, wishlist order, and other course priorities remain unchanged. A duplicate or ineligible candidate evaluation is rejected. Failed server saves leave the prior state unchanged.

The browser regression uses an isolated synthetic signed-out account. It verifies reload, no guessed code, no copy/mark, unrelated course availability, keyboard repair and focus, exact mocked state persistence, fallback preservation, and viewport reflow from 320 to 1440 CSS pixels. It does not connect to a real Me'yar account or confirm enrollment.

## Narrow-viewport qualification recovery — December 13, 2026

The exact prior product head `6e1dfac1` (quality 1,842 tests; browser run 49100427449, job 151037120063) failed mobile WebKit at 320 CSS pixels after explicit repair: document width 342px. Independent diagnostics found a native criterion select whose label had 270px client width and 317px scroll width, and the demo reset button at x=-40. Local peer evidence for the two fixes was positive, but not exact successor CI. Both causes are corrected in this batch: a min-width-zero responsive grid with a width-constrained native select, and a wrapping ordinary demo toolbar. Product compact management disclosure is unchanged. No global overflow masking, removed controls, academic rule, storage or permission change. The existing reflow matrix remains; browser checks now also require both controls to lie inside the viewport in light/dark at 320px, both criteria to be selectable, reset cancellation to succeed and the exact saved plan to remain unchanged. Graphify index 6ced4ad9 matched current main; SmartScheduleBuilder links to smart-schedule, student-flow-stage and UI tests, DemoWorkspace links to demo provider, theme, feedback and synthetic routes. Exact source was checked on both branches. New exact-head CI and human review required; no physical-device claim or production authorization.

Quality run 49105648661 detected two outdated source assertions requiring the removed nonwrapping toolbar in rtl-mobile-navigation and student-mobile-dock tests. Follow-up assertions require the responsive wrapping container with explicit width bounds, preserve all other checks and retain the real browser reflow/interaction regression. No runtime change in this product follow-up.

The first narrow-control successor passed the previously failing WebKit mobile job on both lanes (49105648653 / 151053529012, 49105666437 / 151053583589). A newly added dark-control assertion failed in Chromium (product desktop/mobile and safety desktop). Artifact 16673125317 was inspected; the generic failure screenshot captured the outer test page rather than the isolated repair page, so it does not identify the offending control. The new probe uses the real accessible theme selector, waits for committed theme and painted layout, asserts the same viewport/width bounds, and records the exact control name, geometry, document width, theme and isolated screenshot on failure. No control is hidden and no tolerance is increased. The current peer source-guard fixes are preserved as the first parent; no duplicated test-guard changes. New exact-head CI remains required.
