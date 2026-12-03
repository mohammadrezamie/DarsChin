# DarsChin mobile administration navigation

October 27, 2026. Historical change scope: the `mohammadrezamie/DarsChin` repository only. No changes were made to Tekin, production infrastructure, real records, other repositories, or their settings.

## Observed UX problem

In Chromium at 320–430 px, the administration header was approximately 290 px tall. The section button was in that header and disappeared when the administrator scrolled down a table or form, requiring a return to the top to switch sections. Repeated large text and the English `DARSCHIN / CONTROL CENTER` label also took usable space.

## Implemented change

- On small screens, hide secondary long copy and reduce heading size and spacing. Keep the Persian title and environment badge; preserve the longer copy on desktop.
- Below 1024 px, keep a contextual mobile/tablet command bar with a named Sections button, a management label, the active section from `?tab=`, and a directional icon. The button's minimum touch target is 44 px.
- Stick the bar to `top:0` in the demo; its banner is no longer sticky. Under the real account navbar, use `top:68px`. Apply exactly one offset class to avoid the real conflict found in the initial browser run.
- Preserve the RTL drawer, search and grouping, `aria-modal`, Escape handling, and scroll lock. Only move its trigger nearer the user. Management access and permissions stay unchanged.
- Leave desktop navigation and real APIs unchanged.

## Research references

- [Nielsen Norman Group: discoverable mobile navigation](https://www.nngroup.com/articles/find-navigation-mobile-even-hamburger/) informed the visible, clearly named trigger that remains accessible while scrolling.
- [W3C WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/) informed focus visibility, target size, and keyboard checks, not a claim of conformance.
- [MDN: sticky positioning](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/position) informed measurement to avoid stacked bars covering content.

## Recorded QA and limits

- All 12 targeted tests passed across `tests/admin-mobile-command-bar.test.tsx`, admin navigation, and RTL mobile navigation. TypeScript also passed.
- The isolated `bun run qa:full` gate exited 0: frozen Bun install, TypeScript, 324 Vitest tests in 59 files, extension, Vite and Express builds, and synthetic API smoke.
- Playwright/Chromium exercised `/demo/admin` at 320, 360, 390, 430, 768, 1024, and 1440 px. Mobile header height fell from about 290 to 188 px. At 320–768 px the bar stayed at the viewport top after an 850 px scroll. Escape closed the drawer and the focus trap kept focus inside while open. Searching the Persian word for “bank” and selecting the course catalog navigated to `?tab=courses` and updated the active label. Desktop navigation appeared instead of the mobile bar at 1024 and 1440 px. All seven viewports passed without document overflow or page errors.
- The initial browser run found conflicting `top-[68px]` and `top-0` classes, then passed after correction. The 360 px check also initially raced navigation; it passed when the assertion waited for navigation to finish.
- Physical Safari/iPhone, a real administrator account, assistive technology, high-density data, and production still required separate checks at recording time.

This was a UI change only. It did not alter permissions, student information, API contracts, or academic rules.
