# Student mobile navigation and compact workspace

October 27, 2026. Historical change scope: the `mohammadrezamie/DarsChin` repository only. Tekin and any other repositories were read-only references.

## Observed UX problem

The earlier student workspace placed seven tabs in a scrolling row below the header and alerts. On 320–430 px screens, students had to find and horizontally scroll this row to get from the timetable to registration or support. Calling `button.scrollIntoView` on tab changes moved the whole document, causing an unintentional jump. Persistent demo controls and warnings consumed space at the top, and secondary academic statistics stayed open in a crowded three-column grid.

## Implemented design

- Below 768 px, a fixed, thumb-accessible dock provides **Courses, Schedule, Registration Queue, and More**. The principal targets are 56 px tall and the layout accounts for `safe-area-inset-bottom`.
- More opens a bottom sheet with **Suggestions, Passed Courses, Demand Survey, and Support**. It provides large touch targets, dialog semantics with `aria-modal`, focus trapping and restoration, Escape, a close button, and background scroll lock. Closed surveys remain unavailable and give the reason.
- Keep the existing horizontal tabs on desktop and tablet; do not duplicate them on mobile. Schedule navigation from the dock moves focus to the selected content. Desktop changes use `scrollBy` on the tab strip only, not the document.
- Move the academic summary into `details/summary` so secondary statistics do not interrupt the main path. Keep the warning that sample charts are not official.
- Compact the demo header on mobile, retain longer explanations in `details`, and keep demo tools on a short horizontal strip rather than several rows. Reserve bottom space for the dock and system safe area. No desktop features were removed.

## Design references

- [Android Developers: layout and navigation patterns](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns) informed bottom navigation for three to five primary destinations, secondary overflow, and width-sensitive desktop navigation. The design adapted this to three frequent student tasks plus More.
- [W3C WCAG 2.2: new criteria](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/) informed touch target size, visible focus, keyboard operation, and avoiding content obscured by fixed elements.
- These are design references, not conformance certification or complete user acceptance. The flows still require validation with real students.

## Recorded QA

- Implementation: `src/components/StudentMobileDock.tsx`, `src/components/StudentDashboard.tsx`, and `src/pages/DemoWorkspace.tsx`; targeted tests: `student-mobile-dock` and `student-dashboard-mobile-ux`.
- All 13 targeted RTL/dock checks passed. The isolated `bun run qa:full` gate on restored source matching the recorded SHA passed 321 Vitest tests in 58 files, frozen Bun dependencies, TypeScript, frontend/Express/extension builds, and synthetic API smoke (exit 0).
- Chromium/Playwright on `/demo/student` at 320/360/390/430/768/1440 px passed: dock only on mobile, Escape and button dismissal, focus inside the sheet, navigation to support and registration, closed demand survey kept inactive, 56 px targets, zero page errors, and no document overflow.
- Physical Safari/iPhone, authenticated live accounts, timetables with thousands of entries, screen readers in all languages, the public Vercel frontend, and VPS acceptance still needed independent checks at recording time.

No real credentials, student database, VPS settings, or other repository were changed.

## Browser regression: overlapping sticky tablet bars

At 768, 1024, and 1440 px, Chromium showed that scrolling to 500 px made the demo banner (135–183 px tall) overlap the workspace tab strip at `top:68px`. The demo announcement is no longer sticky. Only the demo destination bar stays pinned via `md:top-0`; the authenticated workspace preserves `top-[68px]` under the main navbar. After the fix, all three viewport checks reported `overlap=false`; the six-width retest reported `CHROMIUM_FAILURES=0`. `student-mobile-dock.test.tsx` covers the regression. The recorded full gate remained 321 tests in 58 files.
