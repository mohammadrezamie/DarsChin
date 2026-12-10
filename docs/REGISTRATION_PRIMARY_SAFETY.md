# Ambiguous saved primary group recovery

The teacher step, journey progress, and manual Me'yar queue use the same distinct saved-group test. A course with two different saved groups is not counted as having a confirmed primary. A duplicate occurrence of the same offering ID is not a second group.

For an ambiguous course, the queue does not display a guessed registration code or group and blocks copy and checklist marks. Courses that depend on that unmarked corequisite remain locked, while independent courses can still proceed. The weekly view retains the stored groups for read-only inspection. Neither loading the plan nor looking at the warning changes the saved plan.

The student can return to the teacher step and explicitly choose one currently eligible group. That action submits the new primary through the existing plan API, retains displaced groups as ordered fallbacks, and leaves other courses, wishlist order, and saved priorities alone. Rejected saves leave the old plan and require review. No action submits or verifies enrollment in Me'yar.

The signed-out browser check uses an isolated synthetic two-primary fixture on the real student route. It covers the blocked row, unrelated course, reload, explicit repair, retained fallback, and unchanged unrelated choices. This is not a production deployment or real-student data validation.
