# Next-generation university companion — transformation charter

Owner direction December 11, 2026; #481 extends #423 and the binding cohesive-batch directive. Quality is the constraint, not time. This charter is a proposal for a broader product identity and architecture, not approval of a new name, university authority, official registration integration, or deployment.

## Product and role journeys

| Persona | Canonical job-to-be-done | Required boundaries and acceptance |
| --- | --- | --- |
| Student | Understand progress and permitted workload; pick courses once, compare instructors, resolve class/exam conflicts, prepare manual registration queue | Preserve profile, actual history, chart versions, eligibility uncertainty and queue; no fabricated official rules or registration (#421) |
| Department head | Plan the next term using verified demand and resources; review charts and publish approved plans | Department-owned courses only; real teaching availability, no student-clash constraint in department schedule; explicit draft/revision/export (#418, #154, #287) |
| Department delegate | Carry out assigned requests, scoped reporting and preparation without sharing a manager account | Proposed delegation workflow: grantor, scope, permitted actions, expiry, revocation, audit; deny by default; no new authority until server policy and tests are approved |
| Education staff | Coordinate academic catalog, term/version changes, review queues and oversight across authorized units | Proposed campus/degree/major scope, separation of approval and editing, audit, no super-admin escalation or authority inferred from persona name |

Four product personas are not four implemented authorization roles. Current adminWorkspaceAccess differentiates super-admin, full admin panel and scoped demand-only admin. Preserve server authority. Map existing API permissions and data boundaries before any new role; test negative cross-scope access, revoked grants, stale sessions and explicit approvals. Record uncertainty, never guess academic regulations. The existing Me'yar manual workflow remains authoritative until verified integration is separately approved.

## Identity and design

Current public name stays DarsChin. Explore names with a broader academic companion meaning, distinct pronunciation, Persian and Latin spelling, short accessible labels and recognition. Before choice, screen domain, trademark and confusingly similar products in relevant jurisdictions; verify ownership, then obtain explicit owner approval. Do not rename storage/session keys, packages, repository, domains or URLs as a cosmetic operation. Inventory PWA manifest, extension identifiers, downloads, emails/SMS, docs, backups and external references; plan compatible redirects and rollback. This candidate centralizes the current display wordmark and icon path without changing the displayed name or existing metadata. This is a first seam, not a complete brand inventory.

Original visual identity: warm, human, refined and distinctive; expressive but restrained optical-glass navigation and tactile controls, opaque readable data surfaces, accessible contrast, local Persian typography, meaningful motion, reduced transparency/motion and keyboard/screen reader support. Role-specific accent colors convey navigation categories, not authorization or status. Do not copy IRC, Apple assets, third-party site layout or logos. Create a versioned design library and real representative screens; test all states rather than a static hero alone.

## Technology decisions

Current baseline React 19, TypeScript, Vite, Tailwind, Motion, Express, Zod, Vitest and existing isolated browser gates. No dependency or database migration in this candidate. Evaluate alternatives with reproducible representative work, bundle and runtime cost, license, maintainability, Persian RTL, accessibility, offline/local fonts, deployment and rollback. Prefer modular monolith with explicit domain boundaries until evidence demonstrates a need for more services. Candidate evaluations:

- [React Aria](https://react-aria.adobe.com/) versus native primitives for accessible complex UI and RTL; no wholesale parallel UI library.
- [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/overview) for request lifecycle and server state: scoped keys, invalidation, logout/cache clearing, no private data persisted to public caches. Compare to current fetch approach.
- [PostgreSQL](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) persistence #431: transactional write/read parity, migrations, constraints, scoped access, restoration and concurrent writes; policy defense in depth, not a substitute for application authorization. Benchmark on disposable synthetic data; no production DB changes.
- [Storybook](https://storybook.js.org/docs/writing-tests) and [Playwright accessibility](https://playwright.dev/docs/accessibility-testing) for local component-state/visual tests and automated accessibility. Manual screen reader and real device review remain necessary. No mandatory paid tool.
- Scheduling/recommendations: use explainable deterministic constraints and optimization; test candidate alternatives against independent oracles. Treat AI as optional decision support only, not a source of academic truth or automatic enrollment.

## Cohesive packages and acceptance

1. Integrated existing shell/theme/public journey candidate: consolidate #475–#478 against current main, preserve independently merged academic timetable/conflict work, validate combined exact head. Do not merge the individual superseded drafts in parallel; close or retarget only after integrated diff/evidence is reviewed.
2. Product design and representative vertical slices: full canonical student journey; department demand-to-offering workflow; scoped delegate and education task journeys. Brand discovery runs alongside; no final naming without approval. Use one shared design system and migrate legacy screens only when functional parity is shown.
3. Data and API modernization: inventory all mutating operations and authorization boundaries, typed contracts, transaction/read model and performance evidence (#431), synthetic migration and recovery, restore rehearsal before rollout.
4. Production acceptance: representative consenting users on synthetic accounts, >=90% unassisted completion target per core journey, no duplicate required input, fewer errors/time than baseline; WCAG 2.2 AA target, p75 LCP <=2.5s, INP <=200ms, CLS <=0.1 with representative field data; lab evidence reported separately. Browser, physical-device, scope denial, rollback, security and owner visual approval; release only on evidence, no date.

## Integration evidence

Graphify current index/main 62251d31b8be1fa2d3cd8ed5aed9f070e1200e4d: 2,755 nodes and 7,458 edges. Rank files identified admin/academic/curriculum routes, admin/student navigation and domain schema. Admin navigation neighbors include App, Navbar, AdminDashboard and existing role isolation tests. BrandWordmark/BrandMark neighbors include public landing, navbar and auth (and hero for mark). Exact source and GitHub comparisons checked. All four prior candidate workflows passed independently; combined result not implied. Current main changed exam/calendar/timetable/conflict files after original base; no overlapping paths with four candidates. Shared browser-smoke and RTL test edits are merged against their common source, not last-writer-wins. Automated Graphify PR review quota exhausted. English governance translation #480 may overlap the decision ledger; coordinate before merge. No tests run locally; exact combined CI and visual acceptance required. No merge or deployment.

## Integrated gate correction and brand surface boundary

The first integrated candidate 19f847397f4e6d5e7c52ac212de68cf872b8b4d1 passed three isolated browser/auth/demand workflows and TypeScript. Vitest reported 1,419/1,421 passing; two legacy source assertions required hard-coded icon path and wordmark language/text even though rendered output was unchanged. Keep vector artwork, real Persian text, shared component consumers, fallback CSS and metadata checks, and verify actual rendered mark and wordmark instead of hard-coding the implementation. Extend coverage for installed application identifiers, metadata, footer ownership and presentation-only name consumers. Centralize current display name in the landing, authenticated navigation, auth pages, shell loading and footer without changing visible labels, routes, permissions or company identity.

Graphify main/index 4e2e5d8e92faf1c82723038cc4bccf16fa89bd14 matches current main. Directly checked BrandMark, BrandWordmark, SiteFooter, Login and Landing neighbors and the footer's linked SSR test. Main advanced through #480 (seven governance files only, no overlap with candidate paths including ledger); preserve those changes in the PR merge result. This correction completes the integrated identity seam, not a new unrelated micro-PR. Static HTML/PWA metadata remains explicit and parity-tested. Remaining extension/download/email/SMS, help, exports and persistence identifiers require a later brand inventory; do not rename them now. No final brand selection, visual approval, deployment or new role grants. Exact corrected-head quality gates required.
