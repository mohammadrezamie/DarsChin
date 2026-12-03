# Course-selection guidance and registration queue usability

Recorded on 1405/08/11.

## Changes and rationale

- The primary-instructor counter counts only the intersection of **currently chosen courses** and **eligible selected groups**. Stale groups from removed courses, multiple groups for the same course, and ineligible choices must not falsely show readiness.
- The course and instructor steps explain status plainly. Selecting a course in DarsChin is not official registration in Educationalyar.
- The review step opens the same shared registration queue.
- While the plan is saving, lock course and group copy, manual registration marks, reordering, and going back to edit. Do not copy from unstable data.

## Acceptance

1. A leftover group from a removed course counts as zero and does not unlock the next step.
2. An ineligible selected group does not count.
3. With one valid primary instructor across two courses, the counter is one of two and the queue shows only current plan groups.
4. Copy, reorder, and checkmark controls are locked during writes; show the outcome when saving finishes.
5. Run TypeScript, Vitest, and the build on the exact commit. Mobile and desktop visual review and an independent GitHub Pages publication are separate steps.

**Scope:** The landing page, temporary demo, general-education rules engine, roles, VPS, and Tekin were unchanged. The demo remains only a review tool; removal requires a later owner decision.
