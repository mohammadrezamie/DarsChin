---
name: darschin-mobile-accessibility
description: Mobile-first interaction, Persian RTL, responsive layouts, keyboard operation, and WCAG 2.2 accessibility review.
---

# Mobile, RTL, and accessibility

1. Design from narrow layouts upward, but give desktop workspaces the information density and interaction model their tasks need. Test 320, 360, 390, 430, 768, 1024, 1280, and 1440 CSS-pixel widths where relevant.
2. Use semantic HTML, native controls, visible labels, logical CSS properties, and correct language/direction metadata. Keep Persian text RTL while isolating Latin identifiers, URLs, dates, and codes with appropriate bidirectional markup.
3. Check keyboard-only operation, focus order and visibility, Escape behavior, focus return after dialogs, accessible names, form labels, error associations, live status announcements, and screen-reader reading order.
4. Target WCAG 2.2 AA. Verify at least 4.5:1 contrast for normal text and 3:1 for large text and applicable non-text UI components; test reflow, zoom to 200% and 400% where applicable, target size, focus not obscured, reduced motion, forced-colors/high-contrast modes, and status messages. Automated scans supplement, never replace, manual checks.
5. Aim for 44 CSS-pixel touch targets as a project design baseline, with spacing to avoid accidental activation. Respect safe areas, virtual keyboards, browser zoom, and text scaling.
6. Tables and complex schedules must retain meaningful headers and relationships. On narrow screens, contain horizontal scrolling within the table region rather than forcing the whole page to overflow.
7. Never communicate status by color alone. Error messages must explain what happened and how to recover. Do not use placeholders as substitutes for labels.
8. Report unavailable assistive technology, browsers, and physical devices as blocked or untested; do not claim conformance from source inspection alone.
