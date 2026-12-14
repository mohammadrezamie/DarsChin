---
name: vahedchi-layout-composition
description: Build editorial rhythm and responsive spatial composition using real content.
---

# vahedchi-layout-composition

Existing IA determines page count; this skill addresses alignment, proportion, section rhythm and local adaptive layout. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Composition
- Start with a content inventory and sketch a hierarchy at 390 and 1440 CSS pixels. Choose a clear hero focal point and a consistent reading axis. One primary purpose per section; don't stack decorative containers or icon panels.
- Use a bounded content grid, logical inline/block spacing, shared baseline and proportional whitespace. Let Persian line wrapping and actual long labels determine breakpoints; avoid arbitrary fixed heights. Use subgrid only where shared track alignment helps, and container queries only with a tested fallback.
- Separate text, actionable UI and visual proof. A strong visual earns its area by explaining a task; do not make a giant logo or empty panel the subject.
- Preserve mobile-only hamburger and desktop visible links; do not use repeated navigation. Keep information density professional for staff.
## Acceptance
Check 320/390/768/1024/1440, zoom, long Persian strings, both themes and actual screenshots. Compare hierarchy and reading order to the previous owner-rejected baseline. Remove rather than decorate weak sections.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries
- https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout/Subgrid

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.
