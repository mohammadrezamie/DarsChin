# VAHEDCHI 3D quality and free technology

Owner approval: December 13, 2026. VACHI is the final creative mascot name. All new tools and runtime dependencies must be free to use for this project; track license and any paid quota separately. Prefer local execution, no paid cloud rendering or AI APIs. Domain registration is a separate owner-paid infrastructure cost. IRNIC official WHOIS returned no entries for vahedchi.ir in this session; no domain purchase or legal clearance.

## Current implementation

Shared GPU/CPU pose adds 3D arm segment alignment with pitch and roll, elbow/wrist geometry, pitch motion for hair/ears/tail, smooth blink curve, distinct material roughness for cloth/fur/eye/plastic, key/fill/rim lighting, adaptive frame interval based on measured draw cost, and subtle decorative CSS depth. All essential controls stay native, pause and reduced-motion behavior preserved. No new runtime dependency or generated image. This is procedural geometry, not a fully skinned cinematic character or PBR engine. CPU lighting is an approximation, GPU and CPU results need visual review.

## Free next-generation asset pipeline (planned, not installed)

Blender (original meshes, skeleton, shape keys and animation clips), glTF/GLB (asset interchange), Three.js (AnimationMixer, skeletal and morph animation, WebGL fallback; investigate WebGPU only when compatible). Official references: https://www.blender.org/about/license/ ; https://threejs.org/manual/pages/animation-system.html ; https://threejs.org/docs/pages/GLTFExporter.html . Keep assets original or license-compatible, quantify file size and frame time on mobile, retain non-3D fallback, test reduced motion, accessibility and battery impact. Do not require WebGPU or paid APIs to use any student/admin feature. No migration to this toolchain is implied yet.

## Verification

Graphify index d6e34d3fdde79d3d81d838c43605e8f4bc86c3e4 differs from main ea1364abcbe8d79d6ca2c87a3d75e7791765e261; Landing impact checked and exact candidate files inspected; Pasho3D not indexed. Previous head f5ff5cb had five failing assertions in four test files (literal legacy logo/text/theme/anchor source checks), 1521 passed. Tests now assert both old and new rendered identity, preserve old manifest/theme and require new preview anchors to keep focus. Other checks retained. New tests cover spatial alignment, finite poses, reduced motion and material differentiation. New-head CI, opt-in browser validation, native GPU visual fidelity and device benchmarks are pending. No license switch, repository rename, merge or deployment.

Verification update: all four CI gates for 78e9363663aeedc142597053ab32560fd8cebcbf completed successfully. Explicit opt-in visual/browser review remains open.

Next milestone: [VACHI sculpted geometry and interaction](VACHI_SCULPTED_GEOMETRY.md).

Next milestone: [interactive campus studio](VAHEDCHI_CAMPUS_STUDIO.md) connects VACHI's animation to real synthetic planner events and improves drag rendering without restarting the frame loop.

Visual qualification: [grounded scene and articulated legs](VACHI_STAGE_VISUAL_QA.md).

Next: [constrained studio and expressive VACHI](VAHEDCHI_CONSTRAINED_STUDIO.md) adds coherent head articulation while retaining the grounded stage and existing amber iris mesh.

Next: [signature visual finish](VAHEDCHI_SIGNATURE_FINISH.md) refines hair silhouette, ear and headphone details, and integrates stage lighting into the landing visual language.

Next: [smooth software rendering](VACHI_SMOOTH_RENDERING.md) replaces centroid ordering with per-pixel depth and smooth interpolated lighting.

Next: [choreographed performance](VACHI_CHOREOGRAPHED_PERFORMANCE.md) adds eased activity transitions and local gaze filtering. The smooth-rendering baseline passed all four gates.

Next: [character sculpture and arm rig](VACHI_CHARACTER_RIG.md) refines the face and adds a partial analytic two-bone arm rig. This is not a full skinned model.

Next: [grounded lower-body rig](VACHI_GROUNDED_RIG.md) adds fixed leg lengths, coherent ankle/pocket details and contact-aware stage patches.

Next: [original material finish](VACHI_MATERIAL_FINISH.md) adds mipmapped procedural material tiles and differentiated sheen.

Next: [owner-reference implementation](VAHEDCHI_OWNER_REFERENCE.md) adds the folded-arm portrait, neck headphones, fixed book stack and reference-inspired live layout.

Next: [reference character finish](VAHEDCHI_REFERENCE_FINISH.md) adds a hero wink, swept tufts and silhouette details.

Next: [portrait studio and camera finish](VAHEDCHI_PORTRAIT_STUDIO.md) refines the real podium scene and shared lighting without new images.
