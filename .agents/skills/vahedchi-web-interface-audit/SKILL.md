---
name: vahedchi-web-interface-audit
description: Audit actual VAHEDCHI interfaces against locally pinned Vercel Web Interface Guidelines and project-specific RTL and academic safety rules.
---

# Interface audit

Read [the local MIT-licensed Vercel guidelines](references/command.md) in full before review. Source and license are recorded in [the source manifest](../../../docs/design/LEARNING_SOURCES.md). This is a local wrapper around Vercel's original guidelines, not an upstream skill release.

Apply recommendations with context: native keyboard semantics before custom handlers; correct Persian typography, logical RTL, system theme, focus visibility, clear loading/error states, and route-based navigation. Never block paste, disable zoom, obscure permissions or create fake academic results. Do not copy English title-case conventions into Persian. Avoid continuous decorative mascot motion: use short non-looping motion or a still, with reduced-motion support. No engineering controls in customer UI. Verify visually and report exact file/line findings and actual browser checks; do not self-certify WCAG conformance.
