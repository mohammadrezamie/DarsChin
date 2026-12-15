# VACHI character turnaround and orthographic model sheet

Status: technical specification; target artwork not yet supplied or generated. Owner correction, December 14, 2026. A cinematic character pose sheet is not a construction drawing. The owner specifically wants face and body references from all directions so the actual 3D model can be built consistently. The existing owner-supplied image remains primary; the generated pose sheet is supplemental inspiration only, not a new identity or approved final geometry.

## 1. Required reference package

| Sheet | Required views | Purpose |
|---|---|---|
| Full-body orthographic turnaround | Front, front-left 45°, left profile, rear-left 45°, back, rear-right 45°, right profile, front-right 45° | Match silhouette, head/body ratio, garment volume, arm/leg lengths, tail and backpack |
| Head turnaround | Front, both 45° views, both side profiles, back of head | Compare muzzle depth, cheek shape, eyes, ears, brow, hair tuft |
| Detail sheet | Head/ear interiors, eyes/muzzle, hands, headphones, hoodie, backpack, cargo pockets, sneakers/soles, tail root and tip | Resolve modelable construction and attachment points |
| Expression sheet | Same frontal framing with neutral, welcome, guide, thinking, review and celebrate expressions | Preserve facial identity while varying expression |
| Pose sheet | Existing six-pose study plus later approved variants | Movement direction only; never use as a dimensioned turnaround |

## 2. Rules for modelable reference artwork

- Orthographic projection, no wide-angle perspective, tilted horizon, camera roll, cinematic foreshortening, perspective floor or leaning stance. Use exactly the same character at the same scale, camera height, neutral expression and pose. Use a neutral A-pose with feet on the common ground line, arms slightly out to expose torso and garment shape. Keep both ears, full tail and both shoes within frame. No podium, props, decorative arcs or effect overlays obscuring anatomy.
- Lock eye, shoulder, hip, knee and ground heights across body views. Use shared horizontal landmark guides. For head views align ear tips, eyes, brows, nose, mouth and chin; maintain one scale and focal center. Do not mirror asymmetrical tuft, backpack strap or hardware details blindly.
- Use even diffuse studio light, neutral background, readable silhouette and consistent color. The owner reference establishes the design target, not exact numeric proportions or unseen geometry. Treat back/profile details as proposals until the owner accepts the model sheet. Do not infer measured dimensions from the single perspective hero image.
- Provide full-resolution artwork and separate usable views with enough margin for modeling overlays. A composite of independent generated pictures may contain contradictions: review shape consistency before approval. A turnaround is a design reference, not a guaranteed scan or rig.
- Keep the approved calendar logo separate and unchanged. Preserve one actual model, not disconnected per-pose mesh identities or flat pictures masquerading as 3D.

## 3. Development workflow

Read the full skill catalog, owner reference, character-craft, 3D lookdev, asset pipeline, renderer lifecycle and visual regression skills. Inspect exact branch `pasho-model.ts`, `vachi-mesh.ts`, `vachi-rig.ts`, `vachi-camera.ts`, `pasho-renderer.ts`, `pasho-software-renderer.ts` and `Pasho3D.tsx` before editing. The existing shared renderer currently uses perspective-like depth scaling and three framed review presets (full, portrait, elevated). Those are not an orthographic turnaround. Introduce a private deterministic orthographic review path only when implementing the model-sheet comparison milestone: identical neutral pose, fixed pitch/roll, exact yaw steps, no scene travel, identical scale, no decorative stage obscuring the body. Keep production and public camera controls unchanged. Both renderers must use the same geometric transform. Do not claim that a perspective screenshot satisfies the model-sheet contract.

Compare current rendered character against accepted target drawings in front/profile/back views; correct shared geometry, then materials, then rig and expression. For each pose compare silhouette, proportions and attachment stability; validate transition and reduced motion. Store design references under this directory only; QA captures of actual code are separate browser artifacts, not generated concept imagery. No Vercel deployment for iterative development. No generated still replaces live model.

## 4. Owner authorization

No image generation or generative image editing without explicit owner permission for that specific image task. "Continue" means continue actual repository development, not authorization to generate images. This written specification does not authorize creation of new images. The previously generated pose study is retained by explicit owner request, and does not change the original reference. The target model-sheet artwork is pending explicit permission or owner-supplied artwork. The machine-readable [model-sheet specification](model-sheet-spec.json) records the view matrix and source status; it is a design contract, not completed artwork or implemented renderer.

Source review: Graphify main index `13280a3a8305c80749040b989dd471308da30f72`; exact branch `6973c089a2bc3b7d1732d1a8118681073ebdd11c` camera, renderer, research review and tests inspected. Prior six checks passed. No runtime geometry changes in this reference registration commit. No new images generated.

## Production-reference correction and actual renderer comparison

Owner rejected crowded, childish, Persian-labelled and inconsistent generated boards, including wrong name, green eyes, changed wardrobe or missing accessories. Do not archive these as approved artwork. Keep future reference imagery white/contrasting, large, minimal English labels only, with technical explanations in English Markdown. The owner delegates selection of necessary reference work; prior specific image authorization rule remains. The actual code now supplies an internal fixed-scale orthographic capture path for both renderers, 8 body and 6 head angles, no stage/travel, neutral solved pose, separate screenshots in the existing browser artifact gate. These are current model evidence, not the target illustration or proof of matching it. Full-resolution original transfer and a consistent accepted target drawing remain outstanding.
