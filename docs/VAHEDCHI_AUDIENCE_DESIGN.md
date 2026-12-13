# VAHEDCHI audience-specific design contract

Owner directive OWN-VAHEDCHI-AUDIENCE-DESIGN-20261213. Preserve one brand but distinguish student engagement from professional operations.

Student: original mascot, local 3D, responsive discovery, pointer-following ambient light and bounded icon parallax. Use a fine mouse only. Pointer coordinates stay transient on the explicitly opted-in element; no global listener, analytics, persistence, real-data input monitoring or external request. Motion cannot move click targets or change navigation/eligibility. Respect reduced motion, coarse pointers, forced colors and normal focus. The management entry card is not animated; ambient landing decoration is public discovery only.

Professional: department heads, class representatives, educational administration and academic specialists need fast access, search, predictable navigation, dense but readable information, consistent status cues and keyboard/mobile support. No mascot, mascot rail or student motion. The existing management demo receives flat surfaces, compact shortcuts and neutral icon treatment; the existing search, grouped navigation, actual actions, data warnings and permission filtering are unchanged. Existing roles are not expanded. Future separate representative and specialist surfaces must follow the same contract; this batch does not claim their implementation.

Scope: opt-in VAHEDCHI synthetic preview. The student companion allowlist also excludes the admin demo even when its separate preview flag is enabled; direct frame rendering has the same defense. Production authentication and academic logic are untouched. No new dependency, paid service or generated image.

Graphify index d6e34d3fdde79d3d81d838c43605e8f4bc86c3e4 (2789 nodes, 7553 edges) is behind main a96d28fa5028c4af9f1d9fd4783f8000f95654ba. Landing and AdminDashboard impact inspected, including existing dashboard, curriculum, imports and administrative navigation. Newer brand components inspected at exact branch baseline 1cee1c95717f98620d9849eca51160cb6f0eb2c4. No graph-based verification of the new branch claimed.

Acceptance: bounded pointer coordinates, motion gating, reset, SSR absence of admin companion and motion attributes, existing role/data readiness assertions retained; browser check actual pointer movement and reduced motion on fine pointer, coarse pointer inactivity, management rail absence and existing navigation. Exact-head tests and real visual/device review pending. Rollback: revert this atomic batch; no production deployment authorized.

Professional navigation implementation follow-up: [normalized search, keyboard entry and recent destinations](VAHEDCHI_PROFESSIONAL_NAVIGATION.md).
