---
name: vahedchi-3d-asset-pipeline
description: Inspect, validate, license and optimize models, textures and animation assets.
---

# vahedchi-3d-asset-pipeline

Existing character craft covers integration; this skill owns reproducible asset preprocessing and before/after validation. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Asset workflow
- Record author/license, source revision, unit scale, axes, pivot, mesh topology, rig, clip names, texture sizes and compression. Preserve editable originals and never mutate the only source asset.
- For GLB/glTF, inspect and validate before editing; compare original/output size, geometry counts, textures, skinning, morphs, names, bounds and animations. Choose compression only when the target renderer supports the decoder. Test meshopt/Draco/KTX2/WebP alternatives with actual load time and visual loss; do not apply repeated lossy conversion blindly.
- Use a reproducible reviewed toolchain and exact versions, no arbitrary online asset upload or remote installer. Any externally authored asset requires rights for public project distribution. Do not expose private source assets or tokens.
- Verify static fallback image or accessible equivalent and reserve layout dimensions before load. Preserve the approved fox identity, including expression and silhouette.
## Acceptance
Validate the output and compare multi-angle screenshots, all intended clip transitions, decode time, memory and file size against baseline. Do not ship a smaller asset that changes appearance or breaks the rig.

## Sources

- https://gltf-transform.dev/cli
- https://gltf-transform.dev/modules/functions/functions/inspect
- https://registry.khronos.org/glTF/

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.
