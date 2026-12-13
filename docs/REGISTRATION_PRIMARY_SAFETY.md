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
