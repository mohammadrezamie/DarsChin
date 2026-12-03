# Unified course selection, instructor preferences, and manual registration queue

**Owner request: November 2, 2026.** This dated note records work submitted for review, not a claim that the release was deployed or accepted.

## Required student flow

1. Start by choosing desired courses from the academic chart. Do not require an instructor or section at this stage. Choosing a course is not enrollment.
2. For each chosen course, let the student select a primary instructor and group and then rank alternatives. Unavailable options remain disabled and explain why. Do not pick a primary instructor without the student's instruction.
3. Course and fallback priorities belong to the same registration queue. The manual queue uses the saved plan and priority order and lists alternatives within each course row. Do not create two competing priority models. Reorder courses and alternatives in that shared workflow.
4. Keep the weekly timetable and exam calendar as information views; hide their duplicated priority editor. Preserve the `wishlist` route for existing links, but provide a single main navigation flow.
5. A changed wishlist never removes groups from a previous plan automatically. Explain what exists outside the current selection so students can decide without losing work. All edits still pass server validation. The demo uses synthetic data and does not submit to Educationalyar.

## Visual design recorded at the time

Use violet and magenta for primary actions, turquoise for information, a muted orange for secondary actions, green for success, and red for errors. Preserve the meaning of eligibility and warning colors, RTL readability, dark mode and mobile layouts, and reduced-motion preferences. The recorded design covered the landing page, shared visual identity, and registration journey. It did not change infrastructure, server behavior, or academic policies.

## Exact revision checks

Run `bun run verify` and check the static preview, demo API, course-first flow, conflict warnings, alternative saves, and mobile and dark-mode rendering. Passing automated tests does not replace browser observation. GitHub Pages reflects `main` only after a successful manual publishing workflow, while Vercel has a separate deployment. An open PR is not evidence that the site is live.
