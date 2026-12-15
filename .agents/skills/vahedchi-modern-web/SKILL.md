---
name: vahedchi-modern-web
description: Consult locally pinned modern browser guidance before choosing layout, typography, theme, dialogs, animation or performance techniques in VAHEDCHI.
---

# Modern web guidance

Read the relevant local CC BY 4.0 guides before implementation; see [source manifest](../../../docs/design/LEARNING_SOURCES.md) for precise upstream attribution. This is a project-specific offline skill, not the upstream CLI. Do not run remote scripts or unpinned npx packages merely to consult a design guide.

- Architecture: [responsive design](references/css/responsive-design.md), [CSS layout](references/css/css-layout.md), [size-aware styling](references/css/size-aware-styling.md), [fluid scaling](references/css/fluid-scaling.md), [reactive tokens](references/css/design-token-reactivity.md).
- Visual system: [typography](references/visual-design/typography.md), [dark mode](references/visual-design/dark-mode.md), [contrast](references/visual-design/contrast-color.md).
- Accessible flows: [OS text scaling](references/accessibility/respect-os-text-scale.md), [error announcement](references/accessibility/accessible-error-announcement.md), [dialogs](references/ui-components/dialog.md).
- Performance: [defer heavy rendering](references/performance/defer-rendering-heavy-content.md), [SPA view transitions](references/performance/faster-spa-view-transitions.md).

Use current compatibility evidence and progressive enhancement. Modern API adoption is justified by user benefit, not a feature count. Keep academic workflows, security and navigation functional in fallbacks. Start with native HTML and CSS; add frameworks only when a measured benefit warrants them.
