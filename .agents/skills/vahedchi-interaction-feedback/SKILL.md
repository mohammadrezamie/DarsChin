---
name: vahedchi-interaction-feedback
description: Craft tactile, accessible hover, press, focus, pending, success and error states.
---

# vahedchi-interaction-feedback

Unlike general accessibility review, specifies state-to-visual behavior of each interaction. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Feedback state contract
- For every actionable control list rest, hover (only devices with hover), keyboard focus, active press, disabled, busy, success and failure. Distinguish toggle state from click feedback. Native button/anchor semantics determine activation; no click-only div.
- Press can use a small transform or depth change; maintain hitbox, text legibility and focus outline. Do not move neighboring controls or obscure labels. Keyboard and touch get comparable feedback. No compulsory vibration, audio, particles or confetti.
- Pending shows immediate acknowledgement; use one admission guard where duplicate submission matters. Success only after authoritative completion; failed/stale responses must restore the correct state and provide recovery. Avoid flashing success for local optimistic intent.
- Preserve the 44 CSS-pixel project touch target and semantic contrast. Use opacity/color/border changes with noncolor indicators where necessary; animations must not be the only feedback. Use reduced-motion alternatives.
## Acceptance
Test Enter/Space as appropriate, mouse/touch, repeated clicks, pointer cancellation, async pending/failure/success, disabled state and focus return. Capture actual interaction, not only a resting screenshot.

## Sources

- https://motion.dev/docs/react-gestures
- https://motion.dev/docs/react-accessibility
- https://www.w3.org/WAI/ARIA/apg/patterns/button/

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.
