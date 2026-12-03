# UI-first student adoption plan

October 26 to November 26, 2026 was a quality and completion target, not a promise to ship without testing. Owner decision OWN-038 was recorded in [the owner decision log](OWNER_DECISIONS_FA.md) through PR #42; UI changes were tracked in [PR #34](https://github.com/mohammadrezamie/DarsChin/pull/34).

## Execution order when asked to continue

1. Review the latest owner direction and repository documentation, then develop or debug the actual UI. Aim for a coherent, professional, clear visual identity and a fast student experience. Keep the backend safe and efficient; fix P0 functional, security, and data-correctness blockers promptly. Documentation accompanies code rather than replacing it.
2. Follow the student journey: landing, no-account demo, student workspace, charts and offerings, conflict detection and timetable, then the manual quick registration queue. Continue into administration and prioritized surveys, forms, errors, and empty states. Integrate the organizational footer from PR #38 and academic changes from PR #37 only after conflicts are resolved and checks pass.
3. Use fluent Persian and proper RTL, without forcing every element right-aligned; local Vazirmatn; balanced whitespace and density; cohesive typography, colors and shadows; legible themes; and restrained motion honoring `prefers-reduced-motion`. The first demo screen must make the next step obvious. Never present sample codes or unverified academic data as authoritative.

## Acceptance before claiming quality

| Area | Minimum acceptance |
| --- | --- |
| Display | 320, 360, 375, 390, 430, 768, 1024, and 1440 px, plus ordinary zoom |
| Context | Light/dark/system, Persian RTL, long copy and instructor names, guest and signed-in states |
| Mobile | No page-wide horizontal scroll or clipped calls to action, cards, or tables; at least 44 × 44 targets; Escape and focus restoration for menu |
| UX | Obvious first action, accurate copy and error feedback, clearly labeled synthetic data, empty/loading/network-error states |
| Accessibility | Control labels, contrast, keyboard focus, reduced motion, and 16 px iOS inputs |
| Performance | Actual mobile-browser payload and load time, without endless waits to interact |
| Backend | Preserve existing API and data, honor access scope, test interaction with PRs #39 and #37 using no real data |
| Release | Run `bun run verify` and browser checks at the named SHA, inspect the mobile build before merge, and disclose unverified backup or server readiness |

## Recorded changes in draft PR #34, October 26

- Replace a 116 px mobile theme control with a 44 px native, accessible selector to fit a 320 px header.
- Expose login in the mobile landing header, tighten logo and spacing, clarify demo and registration calls to action, and compact the preview cards at narrow widths.
- Present above-the-fold benefits as three concise mobile cards, with more detail at wider sizes.
- Rework academic conditions and recommendations for tablet layouts, legible headings and cards, fewer unsupported claims, and animations honoring reduced motion.
- Preserve the earlier conflict and registration queue improvements.

At that checkpoint neither `bun run verify` on the latest SHA nor real browser/iPhone review across the matrix had been verified. A perfect or customer-ready claim was not supported.

## Immediate remaining work at that checkpoint

- Inspect the landing and dashboard header/navigation at 320–430 px on iPhone, login and signup, long text, RTL, and both themes in a real browser.
- Unify student and admin cards/forms, keep dense content touchable and readable, simplify the timetable, and compact the queue with safe reordering and course-only quick copy.
- PRs #34 and #37 used an older base and needed alignment with main and the tested changes from #39. Preserve raw course codes and 44 px targets.

## Recorded integration repair, October 26

- PR #34 was 41 commits behind and 57 ahead, with `mergeable=false`. Resolve in the existing branch rather than creating another competing branch.
- The two-parent merge candidate began from `main=1f28e634` and reapplied only 17 reviewed UI, test, and documentation paths. GitHub then reported `mergeable=true` and `behind=0`. Unrelated files such as governance, the owner decision log, VPS incident records, APIs and sync, TypeScript/Vitest config, and isolated DB tests matched main.
- Align `tests/rtl-visual-design.test.tsx` with both `=== 'Tab'` and `!== 'Tab'` styles, plus Shift+Tab and `preventDefault`. An incorrect escape pattern in the first attempt was corrected and the source reread.
- Restore group-number copy in expandable row details instead of adding a fifth mobile control. Retain the 44 px target, ARIA, and `rulesReady`; course-code copy and the complete course, instructor, and time information remain visible.
- Git mergeability only proves Git conflicts were resolved. Bun, Vitest, TypeScript, build, browser/Safari, API smoke, and Vercel deployment were not executed in this session. Vercel showed a build-rate-limit status. Keep the historical candidate in draft until its exact full gate passes.

## Owner priority correction, 1405/08/06

A backend-, security-, or documentation-only focus is not a substitute for student and administrator usability. Each development cycle should first seek a visible, tested mobile/desktop improvement, with backend work supporting that flow. Truly blocking P0 issues remain exceptions. Make improvements to header, Persian typography, themes, admin, calendar, and queue visible using synthetic data and real viewport checks. The recorded next task was the [compact manual registration queue](REGISTRATION_QUEUE_MOBILE_UX_20261028_FA.md). Do not change university rules without owner approval.
