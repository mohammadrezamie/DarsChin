# Supplemental VACHI sheets: intake and use

The six original-resolution owner-requested generated sheets were received in the archive whose SHA-256 is recorded in [supplemental-sheets-inventory.json](supplemental-sheets-inventory.json). The pinned inventory records original image identities independently of the manifest delivered with the images. These are design references, not measured orthographic geometry. The original owner-supplied illustration remains authoritative.

## Import and verification

1. Use the committed [original reference library](sheets/README.md) directly. Do not reapply the historical transfer patch or replace the approved original artwork.
2. Run `node scripts/check-vachi-reference-sheets.mjs` from the repository root. This strict check rejects missing originals, partial imports, unexpected entries, symlinks, size/digest/header discrepancies, and inconsistent manifest metadata.
3. Confirm the six image blob IDs against the pinned inventory when reviewing any future change. Any replacement requires explicit owner authorization and a reviewed provenance update.
4. Keep original PNGs under documentation, not public assets, product bundles, or deployment payloads. Do not commit the ZIP, a second copy, or an upscaled preview. Do not add any new image without explicit authorization.

All six original PNGs and both archive metadata files have been uploaded as exact Git blobs. The regression test now requires the complete original library, not the previously permitted pending state. The original hero and previous pose-sheet binary imports remain separate.

## Model-development mapping

| Sheet | Intended use | Acceptance boundary |
| --- | --- | --- |
| Body turnaround | Shared torso, head, limb and wardrobe silhouette | Do not treat varying tail positions as rig dimensions |
| Orthographic views | Front/profile/rear visual comparison | Generated views are not measured orthographic projections |
| Head turnaround | Ear, muzzle, brow, eye and fur silhouette | Do not use the open-mouth image as neutral geometry |
| Expressions | Welcome, guide, thinking, review and celebrate targets | One face and rig, not separate unrelated models |
| Outfit and accessories | Hoodie, cargo pants, shoes, backpack, headphones | Preserve approved vector logo; unseen details are proposals |
| Action poses | Shared skeleton gesture targets | Maintain attachment stability, contacts and proportions |

Use deterministic captures of the actual live model and the existing [turnaround specification](MODEL_SHEET.md). First validate neutral geometry under fixed scale and camera, then materials and fur, then expressions and transitions. Do not substitute stills for the live mascot or expose research controls to customers. The supplied images do not change the visual approval or release gate.

## Evidence and limits

The archive was decoded locally; all six PNG dimensions and SHA-256 values matched the supplied manifest. The strict verifier was exercised against the six original files, missing and partial directories, byte tampering, symlink substitution and manifest inconsistency. All eight uploaded Git blob identifiers matched their original archive bytes. Exact-head CI is a separate acceptance gate. No runtime, dependencies, permissions, production configuration or academic policy changed.
