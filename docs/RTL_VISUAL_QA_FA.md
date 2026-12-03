# Persian pilot: visual and RTL QA guide

Design record: October 25, 2026 (1405/08/03). At recording time the changes were on main; visual checks on real browsers and mobile devices were still pending.

## Persian design contract

- Product pages, forms, lists, cards, and messages use `lang="fa" dir="rtl"` with right-aligned Persian by default. Avoid center alignment as a blanket rule for headings, errors, forms, or reports.
- LTR applies only to intrinsically LTR values such as phone numbers, emails, URLs, times, and codes. Their labels and control placement remain RTL.
- Serve Vazirmatn from the repository's local WOFF2 assets without a Google Fonts or CDN dependency. Mobile text inputs should be at least 16 px to avoid unexpected Safari focus zoom.
- Use 12–20 px rounding; predictable 8/12/16/24 px spacing; high-contrast main copy; and legible supporting copy on light and dark surfaces.
- Touch controls need at least 44 px, visible focus, clear disabled states, and uncut Persian text. Respect `prefers-reduced-motion`.
- The mobile drawer opens from the right, locks background scrolling, supports Escape, backdrop and close-button dismissal, traps focus while open, and restores focus on close.

## Historical implementation scope

| Area | Recorded implementation |
| --- | --- |
| `src/index.css` | RTL, surface/border/shadow and theme tokens, inputs, focus, reduced-motion behavior, and mobile CRUD/user cards |
| Landing hero and navigation | Fluid heading, direct student/admin demo calls to action, RTL header, and right drawer with focus and scroll handling |
| Theme selection | Light, system, and dark options with a mobile state icon |
| Login, registration, recovery | Consistent forms, right-aligned headings and logo, phone-friendly widths |
| Student workspace | Single-column navigation below 390 px and two columns at wider phone sizes, as recorded at this stage |
| Administration and user access | RTL navigation, labeled mobile data cards, and visible touch-friendly permission controls |
| Weekly timetable | Mobile day selection with real 07:00–20:00 grid; seven days on desktop; untimed classes listed separately |
| `src/fonts.css` | Local Vazirmatn WOFF2 weights from 100 to 900 |
| Record, file, extension, password dialogs | Accessible roles, internal scrolling, 92dvh maximum height, and 44 px close control |
| `tests/rtl-visual-design.test.tsx` | Source checks for RTL, local fonts, input sizing, menu, table cards, and mobile timetable |

## Manual browser matrix

| Viewport | Expected behavior |
| --- | --- |
| 320 px | No document-wide horizontal scroll; single-column student tabs, usable demo and login controls, dismissible menu |
| 375 px | Header and theme selection fit; focusing the phone input does not unexpectedly zoom |
| 390 / 430 px | Two-column student tabs in the recorded layout, readable admin permissions, uncut calls to action |
| 768 px | Logical form columns and usable administration tables without abnormal vertical scrolling |
| 1024 px | Right administration sidebar and complete, readable navigation |
| 1440 px | Balanced cards and headings without excessively wide columns |

At each width, check light, dark, and both system themes; 200% browser text and page zoom; keyboard-only Tab, Shift+Tab, and Escape; reduced motion; iPhone Safari; and Android Chrome.

### Core demo scenarios

1. At `/`, check the right hamburger, logo and Persian copy, demo entry without signing in, and scroll lock while the menu is open.
2. At `/login`, `/register`, and `/forgot-password`, verify RTL labels, usable phone/password inputs, visible focus, and errors.
3. At `/demo/student`, check actions, all seven destinations, long Persian strings, and light/dark.
4. In the student's weekly timetable, switch days, check the 07:00–20:00 grid, overlaps, and untimed classes.
5. At `/demo/admin`, verify the right drawer, section search, create/edit forms, and mobile data cards.
6. At `/demo/admin?tab=users`, check roles, permissions, touchable checkboxes, and manager scope.
7. For admin and student demand surveys, test long forms and course selection without clipping or adjacent overlapping controls.
8. At `/demo`, check planner and scheduling cards, both themes, and error states.
9. Review dialogs, empty and loading states, alerts, and large-font browser layouts separately.

## Visual issue reports

Record the URL path, viewport width × height, browser version, theme, reproduction, before/after screenshots without student data, category (RTL, font, spacing, frame, color, motion, focus, or overflow), P0–P3 severity, and exact commit. Example: at `/demo/admin?tab=users` in Safari dark mode at 320 × 720, a permission checkbox overflows its card (P1).

## Recorded deployment visibility limitation

An unauthenticated request to the recorded [Vercel student preview](https://dars-chin-slrc0sppn-tna12.vercel.app/demo/student) reached Vercel sign-in instead of the app. That was an access boundary, not a CSS issue. Do not change deployment protection without the owner's decision. When safe access is available, repeat the viewport matrix in real browsers. Vercel READY establishes deployment completion, not public accessibility or visual acceptance.

## Release gate

Run `bun run lint && bun run test && bun run build` and the browser matrix on the exact final commit. A source change or the existence of tests alone is not visual acceptance. Do not advertise a prior Vercel commit as the latest. Real student information is not needed for UI testing.
