# VACHI — canonical owner-supplied character reference

Owner decision: December 14, 2026. This is the visual target for the **existing VACHI character**, not a new mascot and not a requirement to keep one static pose. The owner supplied a full-body fox illustration and explicitly requested that every future character implementation be compared to it. The approved calendar SVG and VAHEDCHI / VACHI names remain locked.

![Owner-supplied VACHI reference, reduced preview](vachi-owner-reference-preview.webp)

## Source integrity and status

| Item | Value |
|---|---|
| Original uploaded filename | 7D9AA9C7-0DDB-401E-9122-1500818C1227.webp |
| Intended canonical original path | `vachi-owner-reference.webp` (full-resolution file upload pending) |
| Original format and size | WebP, 1122 × 1402 px, 129924 bytes |
| Original SHA-256 | `7dc33dc3a4e95f1b503cd8e02689576786df3bf4badc7eaea341bf450c738472` |
| Expected original Git blob | `22993d05112a22346d3b920723da487cfb4aea00` |
| Committed reduced preview | `vachi-owner-reference-preview.webp`, 192 × 240 px, 5046 bytes |
| Verified preview Git blob | `f787e9638e948a2504378c8a621d45bc810b02f5` |

The preview is a proportional downsample of the supplied file, not a generated reconstruction or a screenshot of the current application. It is sufficient for identity orientation, not fine surface inspection. The current connector cannot transfer the original attachment bytes directly; an exact unmodified copy is retained outside this repository for upload at the path above. Verify the original checksum on arrival; do not silently substitute an upscaled preview or another image. The owner authorizes reference storage in this repository; no separate artwork redistribution license has been established. Keep reference files in docs only, not public assets, product bundles, or production deploy payloads.

## Invariant character design

- Anthropomorphic fox with a large expressive head, upright pointed ears, orange swept tuft, prominent dark brows, warm brown eyes, small dark nose, white muzzle and broad white cheek fur. Preserve characteristic silhouette and approachable confident expression.
- Orange fur with white/cream cheek and tail areas; a large fluffy curved tail with a pale tip. Avoid smooth plastic spheres as a substitute for recognizable facial anatomy and layered fur.
- Teal hoodie with a hood, white sleeve accents, ribbed cuffs and hem; navy cargo trousers with pockets and orange hardware; teal/white high-top sneakers with navy/orange details; dark navy backpack with straps and accents; dark headphones around the neck with teal light detail.
- Preserve the approved calendar logo; the small logos shown on garments/accessories are visual placement cues, not authority to replace or redraw the canonical brand mark.
- Stylized cinematic quality: believable textile texture, fur direction and volume, material separation, expressive face, natural weight distribution, convincing contact shadows. Teal/navy/orange/cream palette. Preserve relative proportions, face, wardrobe, accessories and tail across all poses.
- Blue/teal lighting, background curves and illuminated circular podium belong to this particular presentation. Recreate when useful, not as permanent character anatomy or mandatory decoration in every route.

## Pose and reaction contract

One shared character asset/rig and material system. The following proposed pose library maps to existing `PashoMood` semantics rather than introducing a second mascot or separate unrelated models.

| Existing mood | Pose direction | Trigger / boundary |
|---|---|---|
| welcome | Confident folded arms, asymmetric wink/smile, relaxed stance like the reference | Initial public greeting; one finite arrival |
| idle | Relaxed stance, natural arms, restrained breathing/blink | Rest, no endless decorative distraction |
| guide | Unfolded arms, open palm or pointing gesture toward the relevant tool | Actual contextual guidance |
| thinking | Small head tilt, thoughtful expression, optional hand near chin | Actual review/planning activity |
| review | Attentive posture, raised eyebrow, concerned rather than alarming expression | Real conflict/review cue; never invent eligibility |
| celebrate | Brief genuine smile or positive gesture, return to rest | Only an actual completed action, not fabricated official registration |

Future optional pose variants (wave, seated reading, walking, presenting a timetable) are design candidates, not implemented requirements. Use the same silhouette, mesh/rig, proportions, face and clothing. A pose is joint/expression state, not a new identity. No clothing changes, mascot replacements, separate unconnected character pictures, fake live data or engineering controls in customer UI.

## Implementation and visual acceptance

1. Read this reference, the approved identity, full skill catalog, character-craft, 3D lookdev, asset pipeline, renderer lifecycle and visual regression skills. Inspect current `Pasho3D.tsx`, shared mesh, pose and renderer implementations and exact tests using Graphify plus source.
2. Create an identity/rig inventory and neutral front, three-quarter, side and back comparisons. Only the provided three-quarter view is authoritative for visible details; unseen views require consistent design judgment, not a claim that the source shows them.
3. Improve the actual live model geometry, facial proportions, fur silhouette, garment shape, accessories and materials. Reuse shared model and pose definitions for WebGL and fallback paths where supported. No generated still or hero background used to fake a live model.
4. Qualify each pose, transition, stable attachment, camera, contact, clipping, silhouette and expression under fixed camera/time and both themes. Compare real rendered screenshots and movement recordings against the full reference when available, with reduced-motion and device/resource fallbacks.
5. The supplied illustration defines a quality target, not proof of an existing match. The full original is mandatory for final fine-detail visual acceptance. Owner acceptance remains necessary before operational character activation. No Vercel deployment for iterative development.

Related: [Approved identity](../../APPROVED_IDENTITY.md), [owner decisions](../../../OWNER_DECISIONS.md), [earlier implementation](../../../VAHEDCHI_OWNER_REFERENCE.md), [character craft skill](../../../../.agents/skills/vahedchi-character-craft/SKILL.md).


## Supplemental pose reference and required technical turnaround

The owner explicitly requests retaining the previously generated six-pose study. It is not the primary appearance reference and not a model sheet. It shows folded arms, wave, presenting, thinking, review and celebration in perspective; tilted poses, inconsistent visible details and perspective foreshortening make it unsuitable for construction measurements.

![Supplemental generated pose study, reduced preview](vachi-pose-sheet-preview.webp)

| Asset | Status |
|---|---|
| Pose study preview | `vachi-pose-sheet-preview.webp`, 320 × 240, 6880 bytes, verified Git blob `dfad16e2d64d2030ff1aed5c85fe81fb7c117679` |
| Full pose study | Intended `vachi-pose-sheet.png`, 1448 × 1086, 2191312 bytes, SHA-256 `79dd092316252ff9087ee3484831f93754266734cb4291fd61a86bf4725e31c6`; original binary upload pending |

Provenance: generated in the preceding conversation without an explicit image request; owner subsequently authorized retention as supplemental reference only. The downsample is derived from the exact generated image; no new generation. The original owner reference remains authoritative. See [the required orthographic character turnaround/model sheet](MODEL_SHEET.md) and [machine-readable specification](model-sheet-spec.json). No new image generation or generative editing without explicit owner permission. The full-resolution originals remain outside Git until exact upload is possible; previews are not suitable for fine-detail visual acceptance.

## Six-sheet supplemental reference library

The owner-approved import of six original-resolution PNG sheets (1122 × 1402 each), with the original archive README and manifest, is stored in [sheets/](sheets/README.md). See the [usage and verification guide](SUPPLEMENTAL_SHEETS.md) and [pinned inventory](supplemental-sheets-inventory.json). These are supplemental modeling references, not verified orthographic measurements or a replacement for the canonical hero image. The separate earlier hero and six-pose originals are not part of this archive.
