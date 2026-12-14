---
name: vahedchi-3d-lookdev
description: Develop coherent 3D lighting, material and camera look development for approved character and product scenes.
---

# vahedchi-3d-lookdev

Existing character-craft preserves identity; this skill defines a technical look-development pass. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Look development
- Audit the actual existing renderer before choosing APIs; the current mascot identity and silhouette are locked. Make a neutral reference pose and turntable, then compare material response and lighting under fixed camera/exposure. Never copy other mascots or use unlicensed assets.
- Specify color-space intent: color textures in their correct transfer space, normal/roughness/metalness data linear, lighting and blending consistent, tone mapping and output transform applied once. With a custom renderer, verify equivalent shader math rather than blindly copying Three.js APIs.
- Use legible form and separation: key, fill and rim or environment contribution; contact shadow; roughness/metalness only when materially appropriate. Avoid overblown bloom, dead black fur, mirror-like plastic and noisy shadows. Calibrate day/night backgrounds without recoloring the character identity.
- Use a purposeful camera and stable framing with safe margins. Model features remain readable at narrow widths. Keep product text and navigation outside canvas, no customer camera controls.
## Acceptance
Capture fixed multi-angle and actual in-page renders in both themes; check silhouette, clipping, normals, textures, materials, eyes, grounding and pose. Compare at the exact same camera to the approved identity reference and owner-rejected rendering. No claim of acceptance before actual visual review.

## Sources

- https://threejs.org/manual/pages/color-management.html
- https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.
