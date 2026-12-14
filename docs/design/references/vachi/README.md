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
