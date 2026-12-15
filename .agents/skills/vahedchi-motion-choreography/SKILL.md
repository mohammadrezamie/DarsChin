---
name: vahedchi-motion-choreography
description: Coordinate motion with reading order, continuity, finite sequences and interruption.
---

# vahedchi-motion-choreography

Existing product-design decides what belongs on a page; this skill specifies how related changes are choreographed. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Design the sequence
- Write the action, trigger, starting geometry, end geometry, semantic result, duration and cancellation rule before code. The resting page must remain usable with animations disabled.
- Use a restrained hierarchy: immediate press feedback (roughly 80–150 ms), short local state changes (150–250 ms), intentional spatial transitions (250–450 ms), and a finite editorial hero only when justified. These are starting hypotheses, not mandatory timings. Never delay route navigation or server state to complete an animation.
- Prefer an ease-out arrival, natural spring for direct manipulation, and reversible motion for interrupted gestures. A closed panel returns to its source; peer navigation should not imply a false direction. RTL mirrors spatial intent, not numbers or text.
- Shared element motion must preserve stable element identity, focus and reading order. Use CSS/Motion layout or native View Transitions when supported. Do not layer two engines on the same transform.
- Gate nonessential motion by reduced-motion preference, avoid perpetual idle loops, and preserve a visible nonanimated outcome.
## Acceptance
Record the story as a timed event sequence and capture start/mid/end states, reverse or interrupt it, rapidly navigate away, and test reduced motion. Reject decorative entrances that repeat on every scroll or hide the actual content.

## Sources

- https://motion.dev/docs/react-animation
- https://motion.dev/docs/react-layout-animations
- https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.
