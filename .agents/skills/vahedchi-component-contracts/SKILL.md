---
name: vahedchi-component-contracts
description: Create consistent reusable component variants and state fixtures, not a second design system.
---

# vahedchi-component-contracts

Extends the existing shared tokens and UI QA with explicit component-level state inventory. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Component specification
- Inventory real controls before creating variants. Define semantic slots, props and accessible name, allowed sizes, hierarchy (primary/secondary/quiet/destructive), focus ring, disabled and async behavior. Use existing theme tokens instead of a new palette.
- Every component must have a small state fixture: minimum/long Persian text, missing data, dense and spacious containers, icon-only with accessible name, error, disabled, keyboard focus, both themes, and reduced motion where applicable.
- Prefer the existing React/Vite test harness and isolated routes or static test fixtures. Storybook is a reference for state-driven testing, not permission to install it or a hosted visual service.
- Preserve existing task APIs, auth, role checks and browser semantics. Never build a duplicate product component to make one screenshot look polished.
## Acceptance
Review reusable variants against two real surfaces, test each behavior and record screenshots under the same token system. Fix the shared component when multiple surfaces show the same defect.

## Sources

- https://storybook.js.org/docs/writing-tests/interaction-testing/
- https://storybook.js.org/docs/writing-tests/visual-testing/
- https://www.w3.org/WAI/ARIA/apg/patterns/

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.
