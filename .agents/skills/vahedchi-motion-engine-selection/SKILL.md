---
name: vahedchi-motion-engine-selection
description: Choose one animation owner per effect and use pinned GSAP references only when justified.
---

# vahedchi-motion-engine-selection

Existing Motion and native CSS remain the default; this is a decision and conditional advanced timeline reference, not a competing global motion policy. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Engine decision matrix
- CSS transitions/keyframes for simple hover/press/reveal. Use the existing Motion React package for gestures, springs, presence and layout choreography. Native scroll/view transitions are progressive enhancement where compatibility and reading order permit.
- GSAP is a conditional option for a demonstrably complex coordinated timeline, SVG sequence or scroll-linked scene that the current stack cannot achieve cleanly. Read the pinned local references under references/gsap before proposing it; do not install or add GSAP solely because the upstream skill recommends it.
- Rive or another authored animation runtime is optional only for an existing licensed asset and concrete state-machine requirement. Do not use a second runtime to replace the approved fox.
- Assign a single owner of transform/opacity/playback on each element. Separate semantic React state from animation lifecycle. Do not introduce smooth-scroll interception or scroll hijacking. Keep content readable if scripts fail.
- Any dependency proposal must document current stack, exact API compatibility, license for runtime (distinct from skill license), size, accessibility, profiling, fallback and rollback.
## Acceptance
Record the decision for each major effect, compare one engine with the simpler baseline, test unmount/cancellation/reduced motion and demonstrate actual improvement. Upstream examples are reference text only; never execute install commands automatically.

## Sources

- https://motion.dev/docs/performance
- https://github.com/greensock/gsap-skills/blob/aed9cfd3277740755f6bfc1155c7aa645403b760/README.md
- https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scroll-driven_animations

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.
