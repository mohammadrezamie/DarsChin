---
name: darschin-browser-qa
description: Real-browser verification of student and management journeys, responsive behavior, accessibility, and release evidence.
---

# Browser quality assurance

1. Start from the exact candidate SHA, changed routes, roles, permissions, and a synthetic isolated environment. Never test with real student data or live university credentials.
2. Exercise complete tasks, not just page loads: onboarding, course discovery, eligibility, timetable planning, saving, demand surveys, management workflows, exports, authentication, and denied access as relevant to the change.
3. Cover 320/390/430/768/1024/1280/1440 viewports, light/dark themes, keyboard-only input, reduced motion, loading/empty/error/success states, and mobile virtual-keyboard behavior.
4. Inspect console errors, failed network requests, focus movement, announcements, scroll behavior, overflow, and whether state survives navigation and reload when it should.
5. Use Chromium, Firefox, and WebKit when the available browser infrastructure supports them. State unavailable browsers and devices explicitly.
6. Capture clean screenshots without personal data and attach them to the PR with viewport, theme, role, route, and SHA. A build or static preview is not proof of end-to-end behavior.
7. Separate pass, fail, skipped, and blocked results. Re-run affected journeys after fixes on the new exact SHA. Never weaken a regression assertion simply to obtain a pass.
8. Reuse the repository's existing browser runner and pinned tooling; do not install Playwright or a new runner merely because a guide mentions it. If a change adds purposeful motion, inspect frame pacing and measure performance at representative viewports. Never expose frame-rate or animation-engineering controls to customers.
