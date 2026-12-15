# Agent skill library and provenance

**Owner directive:** no agent or contributor may start project work without the study protocol and the skills relevant to that work. The approved VAHEDCHI identity and all security, academic, and deployment boundaries remain authoritative.

## Local skills

| Skill | When it is mandatory |
|---|---|
| [Frontend Design](../../.agents/skills/frontend-design/SKILL.md) | Every UI, layout, visual-system, or interaction change |
| [VAHEDCHI Product Design](../../.agents/skills/vahedchi-product-design/SKILL.md) | Every product journey or UI change |
| [Modern Web Guidance](../../.agents/skills/vahedchi-modern-web/SKILL.md) | Every frontend implementation decision |
| [Web Interface Audit](../../.agents/skills/vahedchi-web-interface-audit/SKILL.md) | Every UI or interaction change |
| [Visual QA](../../.agents/skills/vahedchi-visual-qa/SKILL.md) | Every rendered UI change |
| [Quality Engineering](../../.agents/skills/vahedchi-quality-engineering/SKILL.md) | Every contribution and test strategy |
| [Secure Engineering](../../.agents/skills/vahedchi-secure-engineering/SKILL.md) | Every contribution; especially auth, data, CI and dependencies |
| [DarsChin Visual Design](../../.agents/skills/darschin-visual-design/SKILL.md) | Every brand, landing, navigation, theme, or workspace change |
| [Mobile and Accessibility](../../.agents/skills/darschin-mobile-accessibility/SKILL.md) | Every user-facing or responsive UI change |
| [Browser QA](../../.agents/skills/darschin-browser-qa/SKILL.md) | Every UI change and release candidate |
| [Security Review](../../.agents/skills/darschin-security-review/SKILL.md) | Every API, authorization, student-data, import/export, or security change |
| [Quality Gate](../../.agents/skills/darschin-quality-gate/SKILL.md) | Every contribution and merge decision |
| [Font Loading](../../.agents/skills/font-loading-and-performance/SKILL.md) | Any font, typography asset, or font-loading change |
| [International Typography](../../.agents/skills/international-typography/SKILL.md) | Every Persian, RTL, localization, or mixed-script UI change |

## Owner-authorized internal adaptations

The five DarsChin-specific skills were adapted for this repository from the owner's read-only authorized review of TakinTech at source commit `382891f72ed0c86fd8519a20f88feea553fe5113`. The historical inventory counted 54 distinct skill names across three source directories (162 `SKILL.md` files); this was a directory inventory, not a claim that every skill's content was audited. Only the relevant families below were selected and adapted:

| Local skill | TakinTech source skills reviewed |
|---|---|
| Visual design | `frontend-design`, `tna-theme-day-night`, `tna-ux-journeys` |
| Mobile and accessibility | `tna-accessibility-audit`, `tna-mobile-brand-app-shell`, `tna-persian-english-typography` |
| Browser QA | `tna-e2e-browser-qa`, `tna-playwright-cli-exploration`, `tna-motion-gpu-performance-qa` |
| Security review | `tna-static-security-audit`, `tna-safe-dependencies-update` |
| Quality gate | `tna-free-local-ci`, `tna-safe-dependencies-update` |

The source review did not authorize writes to TakinTech, transfer of private data or secrets, infrastructure changes, or installation of unrelated tools. These local English guides are adapted project instructions, not a claim that the source repository's unrelated Laravel, Filament, or deployment skills apply here.

## Licensed upstream material

- `font-loading-and-performance` and `international-typography` are adapted local entrypoints. Their original upstream references are retained unchanged in each `UPSTREAM.md`, with the original MIT license alongside.
- `frontend-design` retains its Apache-2.0 license.
- `vahedchi-web-interface-audit` retains the upstream MIT license and attribution.
- The 13 selected GoogleChrome Modern Web Guidance documents are distributed under CC BY 4.0, with source repository, pinned revision, and per-file provenance recorded in [LEARNING_SOURCES.md](LEARNING_SOURCES.md). The remote CLI is not installed or executed.
- The VAHEDCHI product-design, visual-QA, quality-engineering, and secure-engineering wrappers are local project guidance. They do not claim to relicense third-party material.

## Installation versus execution

Skills are version-controlled instruction files, not npm packages, browser extensions, or background agents. An agent must open and apply the relevant files. No third-party install script is run. Automated checks can verify declarations and file presence, but only a reviewer can judge whether an agent applied the guidance honestly and correctly.


## Complementary cross-project adaptations — December 14

- [vahedchi-art-direction](../../.agents/skills/vahedchi-art-direction/SKILL.md): Develop a distinctive, coherent visual direction and critique real student and education-product interfaces before a redesign.
- [vahedchi-character-craft](../../.agents/skills/vahedchi-character-craft/SKILL.md): Integrate and qualify the existing VACHI character, rig, rendering, materials and meaningful reactions without research controls.
- [vahedchi-data-presentation](../../.agents/skills/vahedchi-data-presentation/SKILL.md): Design meaningful student timetable and education-management data views, accessible visual encodings and safe operator workflows.
- [vahedchi-performance-review](../../.agents/skills/vahedchi-performance-review/SKILL.md): Measure real route responsiveness, animation cost, bundle and rendering regressions with reversible improvements.
- [vahedchi-discovery-quality](../../.agents/skills/vahedchi-discovery-quality/SKILL.md): Review public landing and help routes for accurate search metadata, crawlability and source-grounded AI discoverability.
- [vahedchi-design-debt](../../.agents/skills/vahedchi-design-debt/SKILL.md): Prioritize visual and architectural debt by user impact, evidence, dependency and effort rather than indiscriminate rewrites.

See [source and overlap audit](CROSS_PROJECT_SKILL_AUDIT_20261214.md). These add distinct scope, not parallel baseline quality or security gates.

## Public-site correction — December 14

- [vahedchi-information-architecture](../../.agents/skills/vahedchi-information-architecture/SKILL.md): Require a single canonical destination per user need; audit and remove duplicate content and low-value pages before adding routes.
- [vahedchi-responsive-navigation](../../.agents/skills/vahedchi-responsive-navigation/SKILL.md): Design public navigation with exposed desktop links and a compact-only drawer.
- [vahedchi-content-design](../../.agents/skills/vahedchi-content-design/SKILL.md): Write concise Persian-first content, with an explicit user need for each section.
- [vahedchi-subtractive-review](../../.agents/skills/vahedchi-subtractive-review/SKILL.md): Review interface hierarchy by removing redundant controls and unnecessary presentation before styling.

## Advanced complementary skill expansion — December 14

- [vahedchi-motion-choreography](../../.agents/skills/vahedchi-motion-choreography/SKILL.md): Coordinate motion with reading order, continuity, finite sequences and interruption. Existing product-design decides what belongs on a page; this skill specifies how related changes are choreographed.
- [vahedchi-interaction-feedback](../../.agents/skills/vahedchi-interaction-feedback/SKILL.md): Craft tactile, accessible hover, press, focus, pending, success and error states. Unlike general accessibility review, specifies state-to-visual behavior of each interaction.
- [vahedchi-component-contracts](../../.agents/skills/vahedchi-component-contracts/SKILL.md): Create consistent reusable component variants and state fixtures, not a second design system. Extends the existing shared tokens and UI QA with explicit component-level state inventory.
- [vahedchi-layout-composition](../../.agents/skills/vahedchi-layout-composition/SKILL.md): Build editorial rhythm and responsive spatial composition using real content. Existing IA determines page count; this skill addresses alignment, proportion, section rhythm and local adaptive layout.
- [vahedchi-live-state](../../.agents/skills/vahedchi-live-state/SKILL.md): Design genuinely responsive live state and safe synchronization without fake activity. Extends data-presentation and security with event lifecycle, connection health and reconciliation.
- [vahedchi-motion-engine-selection](../../.agents/skills/vahedchi-motion-engine-selection/SKILL.md): Choose one animation owner per effect and use pinned GSAP references only when justified. Existing Motion and native CSS remain the default; this is a decision and conditional advanced timeline reference, not a competing global motion policy.
- [vahedchi-cinematic-timelines](../../.agents/skills/vahedchi-cinematic-timelines/SKILL.md): Build sophisticated finite timeline sequences and controlled scroll storytelling. Distinct advanced timeline execution, not general choreography or a mandatory new library.
- [vahedchi-3d-lookdev](../../.agents/skills/vahedchi-3d-lookdev/SKILL.md): Develop coherent 3D lighting, material and camera look development for approved character and product scenes. Existing character-craft preserves identity; this skill defines a technical look-development pass.
- [vahedchi-3d-asset-pipeline](../../.agents/skills/vahedchi-3d-asset-pipeline/SKILL.md): Inspect, validate, license and optimize models, textures and animation assets. Existing character craft covers integration; this skill owns reproducible asset preprocessing and before/after validation.
- [vahedchi-3d-renderer-lifecycle](../../.agents/skills/vahedchi-3d-renderer-lifecycle/SKILL.md): Architect renderer lifecycle, capability fallback and GPU resource ownership for web 3D. Character-craft defines brand behavior; performance-review measures whole product; this handles renderer-specific correctness.
- [vahedchi-animation-profiling](../../.agents/skills/vahedchi-animation-profiling/SKILL.md): Measure frame pacing and interaction latency under real motion, not only static screenshots. Extends the broader performance-review with animation traces, dropped frames and concurrent interaction evidence.
- [vahedchi-interaction-visual-regression](../../.agents/skills/vahedchi-interaction-visual-regression/SKILL.md): Capture deterministic interaction states and motion checkpoints in the existing browser harness. Existing visual-qa owns route review; this skill owns reproducible state/transition evidence and comparison.
- [vahedchi-vector-state-machines](../../.agents/skills/vahedchi-vector-state-machines/SKILL.md): Evaluate interactive vector animation state machines for purposeful 2D assets. Complements the 3D fox renderer; this is optional 2D authored-state evaluation, not a second mascot system.

All entrypoints in the versioned catalog must be studied before development. Relevant detailed references are applied selectively; incompatible techniques are not installed simultaneously. The GSAP reference pack is conditional documentation, not a runtime dependency.
