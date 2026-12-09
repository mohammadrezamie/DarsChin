# Product-wide UX and design-system roadmap

Owner directive, December 9, 2026. Decision OWN-PRODUCT-UX-20261209, [issue #423](https://github.com/mohammadrezamie/DarsChin/issues/423). P0 parallel v1 design track; requested, not delivered. The owner wants exceptional visual quality and minimal user effort, not more panels or technologies for their own sake.

## Product principle

One task, one canonical workflow, one clear next action. Reuse verified information, avoid asking twice, and keep advanced options contextual. Preserve functionality, saved work, academic rules, permissions and safe manual registration. The student flow in #421 is the first vertical slice; do not defer redesign until after all features are built. Each feature must meet the same component and interaction contracts before acceptance.

The owner supplied https://irc.srbiau.ac.ir/#home solely as a quality benchmark, explicitly NOT a design or implementation reference. Do not copy its appearance, colors, layout, brand, artwork or code. Firecrawl successfully retrieved public pages after ordinary web retrieval failed; see the benchmark evidence below. DarsChin must have its own original visual identity.

## Architecture and technology evaluation

The reviewed package.json uses React 19, React Router 7, Vite 6, Tailwind CSS 4, TypeScript, Motion, Express, Zod and Vitest. Keep the existing working foundation initially. No wholesale rewrite or library installation follows from this directive. Create small evidence-based spikes, with license/provenance, accessibility, compatibility, security, bundle cost, maintenance, migration and rollback recorded before adoption.

- Design tokens: primitive palette, semantic roles, component states, spacing, radius, elevation, typography, motion and breakpoints. CSS custom properties with light/dark and reduced-transparency variants; evaluate DTCG interchange for portable design assets.
- Component layer: reusable buttons, fields, selectors, dialogs, tables, tabs, feedback, menus, calendar cards and layout primitives. Prefer native HTML; evaluate React Aria for complex keyboard, focus and RTL behavior. Avoid shipping two component libraries for the same purpose.
- Feature layer: student and manager workflows consume shared primitives and typed domain/API contracts. One state owner per workflow; no duplicated selection or competing priority models. Keep authorization and academic eligibility on the server. Refactor incrementally with compatibility for existing links and records.
- Visual language: refined Liquid Glass-inspired navigation and controls, clear opaque reading surfaces, meaningful motion, consistent local Persian typography, restrained academic palette, tactile controls and deliberate spacing. Glass must never compromise contrast, performance or usability. Provide reduced-motion and opaque fallbacks.
- Delivery: route-level code splitting where measured, minimize redundant API requests and client computation, optimize fonts/assets, virtualize large lists only when justified. Evaluate a component explorer such as Storybook and extend existing Playwright gates for visual, interaction and accessibility regression. No mandatory paid service.

## Sequenced parallel delivery

| Track | Deliverable and release evidence |
| --- | --- |
| A | Inventory routes and task flows; identify duplicated controls, baseline task metrics, and approve a canonical student flow (#421). |
| B | Versioned design tokens and accessible primitives; light/dark, RTL, responsive states and component gallery; document visual review. |
| C | Student flow: profile/history and allowance, single intelligent course selection, instructors/times, timetable, single queue. Remove redundant navigation only after verifying compatible access and data preservation. |
| D | Landing and authentication: clear product value, fast entry, coherent identity and accessible forms. Preserve security and role boundaries. |
| E | Manager workspace: demand, charts and new department offering planner (#418), using the same design system with appropriate dense data views. |
| F | Cross-product polish and acceptance: settings/support, loading/empty/error/success states, consistency, real devices, representative usability sessions, final owner review and release checklist (#150). |

Functional development continues in parallel; every PR touching UI must use the evolving shared system rather than add duplicate panels. Sequence proposed, not a calendar estimate.

## Measurable proposed acceptance gates

- Measure first-attempt unassisted task completion, interaction count, time, error/recovery rate and understanding with consenting representative users on synthetic accounts. Aim for at least 90% core-task completion in the pilot, no redundant required input, and measurable improvement over the recorded baseline. Record sample size, scenario, device and limits; do not claim population-wide proof.
- WCAG 2.2 AA target with automated scans and manual screen-reader, keyboard, contrast, zoom and focus review. Aim for 44 CSS-pixel primary touch targets; respect user motion and contrast preferences.
- Core Web Vitals good thresholds at the 75th percentile in representative field data: LCP <= 2.5 seconds, INP <= 200 ms, CLS <= 0.1. Until sufficient field data exists, use reproducible lab baselines and clearly label their limits. Collect only privacy-safe performance metrics with appropriate consent.
- Responsive RTL: 320, 390, 768, 1024 and 1440 px test widths; Chromium, Firefox, WebKit and physical mobile devices. No clipped primary controls, unintended horizontal scrolling, unreadable dark mode or broken focus order. Capture synthetic before/after screenshots per key revision.
- Every release candidate preserves verified behavior, private data isolation, authoritative validation, loading and error recovery. All applicable exact-head checks pass, visual differences reviewed, owner sign-off recorded. No production deployment by this decision.

## Research references

- [Nielsen Norman Group: progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) and [usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) — reduce cognitive burden, avoid unnecessary options, make actions recognizable.
- [Apple HIG: materials](https://developer.apple.com/design/human-interface-guidelines/materials) — material hierarchy and contrast-aware translucent controls, inspiration rather than copying platform implementation.
- [Material adaptive layout guidance](https://developer.android.com/codelabs/adaptive-material-guidance) — adaptive layouts for different screen sizes.
- [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) and [web.dev Core Web Vitals](https://web.dev/articles/vitals/) — measurable accessibility and performance targets.
- [React Aria](https://react-aria.adobe.com/) and [React Spectrum source/license](https://github.com/adobe/react-spectrum/blob/main/LICENSE) — candidate accessible behavior primitives; Apache-2.0 license, evaluate actual package before adoption.
- [Design Tokens Community Group](https://www.designtokens.org/faq/) — interoperable token format candidate.
- [Storybook visual testing](https://storybook.js.org/docs/writing-tests/visual-testing) and [Playwright accessibility testing](https://playwright.dev/docs/accessibility-testing) — component and browser test approaches. Paid integrations are not required.

References reviewed as initial research, not a claim of exhaustive global benchmarking or superiority. Track additional reference evaluations and results in #423. Related #294, #142, #421, #153, #154, #418 and #150.

## Superseding owner decision: quality first, no deadline

December 9, 2026 — OWN-QUALITY-FIRST-REBUILD-20261209. The owner explicitly removes calendar pressure, including the possibility of a multi-year development cycle. Rebuild the entire visual experience from first principles, not another cosmetic patch on the current design. Complete unfinished backend/domain functionality and audit existing architecture for reliability, correctness, scalability, security and maintainability. Technology migration, including replacement of major layers, is permitted when measured alternatives justify it. The earlier recommendation to keep the current stack initially is a provisional baseline, not a binding architecture restriction. Preserve validated behavior, data and permissions through staged, reversible changes; avoid a destructive big-bang rewrite. No rushed release to meet a date; release gates and owner approval remain mandatory.

## IRC public benchmark audit — December 9, 2026

Ordinary web open and indexing search failed. Firecrawl live retrieval returned HTTP 200 for `/`, `/faculty`, `/team`, `/register`, `/auth/login`, and `/sitemap.xml`. The sitemap lists the first three public content routes; navigation also exposes registration/login and home anchors for story, journey, XP, team, sponsors and FAQ. No forms were submitted, accounts created, or private routes accessed. Public homepage HTML was approximately 750,000 characters in the returned rendered representation (not network transfer size). Evidence includes Next.js asset paths, Turbopack-named chunks, CSS Modules, CSS semantic variables, responsive media queries, focus-visible rules, reduced-motion handling, local Yekan Bakh WOFF2 weights, SVG artwork, optimized WebP image URLs, RTL document metadata and a skip link. Public panel resources use a distinct `/_panel/_next/` asset prefix; this suggests a separated panel build, not proof of backend architecture. Screenshot generation returned URLs, but image retrieval for direct visual inspection failed. No full visual evaluation, interaction testing, network benchmark, original source, server code, private panel or WCAG compliance claim is made. Do not store third-party source, assets or signed screenshot URLs in the repository. No code or visuals are to be copied.

## Engineering modernization workstream (proposed)

1. Inventory source modules, routes, APIs, persistence and existing verified behavior; baseline performance, test coverage and failure modes. Prioritize correctness of eligibility, scheduling, registration queue, demand and department offerings.
2. Evaluate front-end architecture against the current React/Vite baseline and alternatives (including Next.js where relevant) using isolated prototypes, not framework popularity. Evaluate SSR/static rendering for public routes separately from authenticated workspaces, accessible component primitives, local fonts, motion, caching and payload budgets.
3. Evaluate backend modular boundaries, relational transactional persistence versus current JSON storage, migrations, backup/restore, concurrent writes, typed API contracts, authorization and observability. Select architecture by demonstrated reliability and operational cost, not novelty. No live migration or deployment without approval.
4. Design an original, coherent visual system from scratch; prototype complete real workflows and compare task success with the baseline before replacing old UI. Maintain feature parity, migration and rollback plans.
5. Release only when end-to-end behavior, security, accessibility, performance, data integrity, real-device and owner visual acceptance pass. Do not invent official academic policies or claim superiority without evidence. Sequence is proposed, not a deadline.

## Schedule solver evaluation checkpoint

[Independent exact reference](SCHEDULE_SOLVER_EVALUATION.md), [#433](https://github.com/mohammadrezamie/DarsChin/issues/433): test-only small-instance oracle for objective and feasibility comparison; candidate engine selection remains open.

## Persistence evaluation checkpoint

[First synthetic benchmark and migration evaluation](TRANSACTIONAL_PERSISTENCE_EVALUATION.md), [#431](https://github.com/mohammadrezamie/DarsChin/issues/431). Graphify and direct source inventory confirm the single-process snapshot boundary. Local JSON versus SQLite experiment completed; PostgreSQL evaluation, concurrency, failure recovery and architecture decision remain open.
