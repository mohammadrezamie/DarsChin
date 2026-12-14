---
name: vahedchi-3d-renderer-lifecycle
description: Architect renderer lifecycle, capability fallback and GPU resource ownership for web 3D.
---

# vahedchi-3d-renderer-lifecycle

Character-craft defines brand behavior; performance-review measures whole product; this handles renderer-specific correctness. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Renderer contract
- Inspect actual WebGL/custom shader implementation and dependency lock before proposing Three.js/R3F/WebGPU. Feature-detect capabilities and keep a meaningful static or software fallback. Never assume a library is installed or force WebGPU on unsupported devices.
- Own exactly one canvas/context and frame scheduler per scene. Render when dirty or during a finite purposeful animation. Pause offscreen/hidden, avoid duplicated RAF callbacks on route transitions and release GPU buffers, textures, render targets, materials, controls and observers on unmount.
- Measure resolution/device-pixel ratio, draw calls, vertex counts, shader cost, memory and actual frame duration. Scale quality without changing the product identity, task semantics or user-visible controls. No permanent technical controls.
- Handle context loss/restore, resize, failed assets, route changes and reduced motion. Keep focusable controls outside canvas and alternate access to any meaningful information.
## Acceptance
Repeated mount/unmount, tab visibility, resize, context failure, reduced motion and low-capability render path must leave no orphan loops or blank tasks. Headless software screenshot is not physical GPU performance proof.

## Sources

- https://threejs.org/manual/pages/how-to-dispose-of-objects.html
- https://threejs.org/manual/pages/cleanup.html
- https://r3f.docs.pmnd.rs/advanced/scaling-performance

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.
