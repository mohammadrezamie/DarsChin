---
name: vahedchi-interaction-visual-regression
description: Capture deterministic interaction states and motion checkpoints in the existing browser harness.
---

# vahedchi-interaction-visual-regression

Existing visual-qa owns route review; this skill owns reproducible state/transition evidence and comparison. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Evidence
- Inventory the real states, viewport and theme; choose stable fixtures, fonts, deterministic animation time and a fixed 3D camera. Save still, pressed, pending, success/error, reduced-motion and meaningful transition checkpoints when affected.
- Use the existing Playwright/browser runner and CI artifacts, not Vercel deployments, unapproved visual SaaS or generated mockups. Capture actual DOM and canvas after readiness; use controlled animation disabling only for static comparisons, and separate running motion recordings.
- Compare to a reviewed baseline, never auto-approve a new screenshot simply because output changed. Review visible diffs for clipped Persian, focus, layout shift, visual hierarchy, material or gesture regressions. Dynamic masks must be narrowly justified and not hide product defects.
- Include interaction assertions, screenshots, trace metadata and a human-readable critique in the PR. Keep public assets free from real student data.
## Acceptance
Exact-head browser checks plus actual human visual review; report unsupported physical devices and motion traces. Reject a release when a material visual issue is unresolved.

## Sources

- https://storybook.js.org/docs/writing-tests/visual-testing/
- https://storybook.js.org/docs/writing-tests/interaction-testing/
- https://developer.chrome.com/docs/devtools/performance

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.
