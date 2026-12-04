# Admin workspace and visual dependency design

**Record date:** October 28–29, 2026. The owner set this work as a P0 product priority. This document preserves the design and the verification reported on those dates. It is not a current status report or approval to deploy, edit another repository, use real student data, or change academic policy. For present behavior, start with the [product guide](PRODUCT_GUIDE_FA.md) and [current evidence checklist](PROJECT_STATUS.md#check-current-evidence).

## Audience, access, and data boundaries

The October design called for student-facing landing pages and a private administrative workspace within the same product. Real administrative navigation requires a server-authorized role or permission. Public or synthetic previews do not grant access to a real workspace.

- An administrator may also use the student workspace. The management entry point appears only for accounts with the required authorization.
- The reserved root identity is defined in `root-identity.ts`. Delegated administrators cannot create root accounts, promote themselves, or grant powers they do not possess.
- `admin.panel.access` alone does not authorize private demand exports. Verify the authorized organizational scope and `demand.export` separately.
- Check access on `/admin` navigation and every protected API. Hiding a link or marking a page `noindex` is not access control. The `/demo/admin` restrictions in the dated tests below describe that particular branch, not every current synthetic preview.
- Design any notification use of phone numbers around a defined purpose, authority or consent, audience and timing, audit, applicable opt-out, and rate limits. Do not expose a bulk list to delegated operators without explicit permission.

## Product design

### Student-first mobile workspace

For 320–767 px, design a short path to the student's next action rather than shrinking the desktop interface. Use compact headers, a bottom bar with four or five destinations and a More control, sufficiently large targets, iPhone safe areas, reduced motion, keyboard support, and readable light/dark modes. Each section should explain what it does, provide a synthetic example, and link to the next action or help.

Introduce PWA behavior in stages: independent manifest, Persian name and icon, and standalone layout. Do not introduce a service worker that caches sensitive data without an approved offline, cache, and logout policy. Device-level Safari/iOS and Android acceptance and icon checks remain separate from reading the manifest.

### Desktop and large screens

Use a readable multi-column layout and role-aware navigation with the same underlying data and API, but do not rely on the mobile arrangement. Test large displays, zoom, keyboard usage, breakpoints, and density. Keep the student and manager experiences distinct within a shared brand.

### Administrative workflows

- Start with service health, active surveys, actionable errors, and recent changes, not tables of database IDs.
- Navigate by university and campus, then faculty or major, degree, entry cohort or track, curriculum, course/group, rule, and demand. Use searchable labeled controls and breadcrumbs; identifiers remain an implementation detail.
- The user directory requires server-side scope, sorting and filtering, pagination, and access audit. Student numbers appear only when present and authorized. Export filters may include role, campus, cohort, and status; enforce authorization, size limits, safe CSV/XLSX cells, and audit. Never export passwords or tokens.
- Separate SMS consent and testing from directory features. No automatic delivery or transfer of numbers before approval; plan recipient selection, preview, cancellation, and audit.
- Root manages delegated officials and their scopes. Delegates operate only within their recorded assignment.

See [administrator workspace](ADMIN_MAJOR_WORKSPACE_FA.md) and the [administrator directory and Excel export record](ADMIN_USER_DIRECTORY_XLSX_FA.md) for related material.

## Visual dependency editor

The owner asked for a workflow like a flowchart, not a form that requires memorizing IDs. The design proposed [React Flow connection handles](https://reactflow.dev/learn/customization/handles), its [playground](https://xyflow.com/labs/react-flow-playground), and `elkjs` automatic layout; the proposal itself is not dependency adoption evidence.

- Represent each course as a node with name, code, credits, and optional importance. Show prerequisites as directed solid arrows and corequisites with dashed lines. Include a legend and textual equivalent; do not rely solely on color or line width.
- On mobile, retain a simple list and accessible source/target selection; expansion to a larger map can be optional. Two-dimensional keyboard-accessible editing is the baseline. Optional 3D is a visualization, not a requirement for editing.
- Stage edge edits in a draft. Validate course existence, curriculum scope, authority, and prerequisite cycles on the server before publishing an audited, timestamped version. Reciprocal corequisites and prerequisite cycles are different cases; do not apply one rule to both.
- Structural prioritization can consider unique downstream courses, longest chain, a bounded dependency path count, and approved weighting. Deduplicate shared descendants in branching graphs; keep AND/OR and corequisite semantics separate. Test long chains, overlapping paths, cycles, unrelated courses, and multiple curricula.
- A structural score is an advisory scheduling aid, not academic value, institutional approval, or evidence of eligibility. Transcripts, capacity, scheduling conflicts, and verified policies still decide the student's options.

Student help covers profile setup, eligibility, conflicts, quick-copy, priorities, demand, and common questions. Manager help belongs in the private workspace. It covers chart and rule workflows, imports, drafts, and reviews. Keep inline help dismissible, reopenable, keyboard accessible, and based on synthetic examples. Update frequently asked questions from verified support patterns.

## Dated implementation and acceptance evidence

| Revision or date | What was reported | Verification and limits |
| --- | --- | --- |
| October 28: student landing and help | Removed administrative promotion from `DashboardShowcaseSection`, `Landing`, `PlannerDemo`, and the student demo on that branch. At that point `/demo/admin` checked `adminWorkspaceAccess`. Added searchable Persian help, seven inline student guides, admin-tab help, local icon, manifest, mobile metadata, and help links. | 322 non-ZIP source files matched sandbox hashes. Frozen Bun install, typecheck, build, API smoke and 340 tests in 63 files passed after two UI issues were corrected. Chromium tested four routes at 320/360/390/430/768/1440 px (24 checks), without overflow or page errors. Signed-out access to the admin demo redirected on that snapshot. No authenticated live admin, hardware PWA, real data, or VPS verification. |
| October 28: read-only dependency analysis | `feat/admin-dependency-insights-map-20261028` added `analyzeCurriculumDependencies`, a 2D read-only chart, selection and legend controls, and Persian explanations for AND/OR rather than raw JSON. Advisory display scoring used 6 per unique downstream course and 10 per longest-chain step, capped at 100. | 324 non-ZIP files matched; 349 tests in 64 files, typecheck, full build and API smoke passed. Chromium verified six widths, a synthetic five-course/four-edge graph including a dashed corequisite, and course selection. This did not test a real admin account or persist edits. |
| October 29: visual connection workshop | The admin rules flow gained a visual prerequisite/corequisite workshop, followed by analytical and advanced AND/OR views. Desktop drag from source to target, sequential mobile/keyboard selection, zoom, search, and server-authorized save were described. The server uses `prerequisite.manage` and validation against invalid duplicates and cycles. API work was [PR #61](https://github.com/mohammadrezamie/DarsChin/pull/61); UI was [PR #62](https://github.com/mohammadrezamie/DarsChin/pull/62). | 328 text files matched the reported #62 head. Frozen install, TypeScript, 373 tests in 68 files, production build and API smoke exited zero. Real drag/drop and touch QA, broader admin UX, Safari/iOS installation, version history, undo/redo, and 3D were not accepted by that record. |

Keep real phone and student numbers out of this graph workflow. Root-only audited Excel export and notification consent are separate requirements. For further development, record exact-SHA RTL, mobile, desktop, keyboard, and authorization checks, plus what was not run. `bun run qa:full` or a static preview alone cannot certify actual account access or deployment.

The owner's note about a common general-education pattern for non-medical undergraduate programs is a research item, not a validated global rule. Obtain authoritative course lists, credits, sequencing, cohort exceptions, and approval through [academic rules intake](ACADEMIC_RULES_INTAKE_FA.md) before any policy change.
