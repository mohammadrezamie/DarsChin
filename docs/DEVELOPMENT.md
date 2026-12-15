# DarsChin development and quality guide

DarsChin is a Persian-first product with a demo still under development. The `main` branch is the reference for accepted work; make changes through short-lived PRs. Exhausting the GitHub Actions allowance is not permission to merge untested changes.

## Before each work session

**OWN-DESIGN-AUTONOMY-20261212 — Binding, repository-wide, December 12, 2026.** The owner delegates the entire visual design, UI/UX, usability and frontend architecture to the development team and its agents. No prescribed visual style, palette, typography, component appearance, layout, motion language or frontend framework is binding. Liquid Glass and Apple-inspired styling are optional references, not requirements. Full redesign or frontend replacement is allowed when justified by evidence, with no arbitrary deadline. Optimize for distinctive, world-class quality, real task success, accessibility, speed, maintainability and security, not novelty for its own sake. This supersedes conflicting historical visual requirements, including OWN-LIQUID-GLASS-20261206. Preserve the academic companion mission, Persian-first RTL, pilot scope, access controls, saved data, academic rules, license obligations, Graphify, exact-head verification and separate deployment authorization. See the [design autonomy charter](DESIGN_AUTONOMY_20261212.md).

Record the rationale of major design or dependency choices, compare measurable alternatives where appropriate, and verify representative real workflows rather than equating a trend or version number with quality.

Read the [repository agent guide](../AGENTS.md), [owner decision log](OWNER_DECISIONS_FA.md), [GitHub publication policy](GITHUB_PUBLICATION_LANGUAGE.md), and [security charter](PERMANENT_SECURITY_POLICY_FA.md). Record each new owner decision with its date, stable identifier, actual status, priority, dependencies and related PR or issue, even if implementation is deferred. A plan in chat or on an unmerged branch is not a decision recorded on `main`.

## Cohesive development batches

**Mandatory owner decision OWN-BATCH-DEVELOPMENT-20261210 (December 10, 2026).** The unit of normal development is a substantial, reviewable milestone, not an individual tiny edit. This changes the cadence of validation, not its rigor.

1. Inspect current main, open PRs, Graphify, and the prioritized backlog. Choose a coherent end-to-end milestone with observable acceptance criteria and an explicit rollback boundary.
2. Implement all related changes within that boundary, including the relevant UI, domain/backend integration, negative and regression tests, and documentation. Write tests during implementation; use targeted local checks or isolated probes where they materially reduce risk.
3. Review the complete candidate for correctness, privacy, security, accessibility, academic-rule preservation, compatibility and unrelated changes. Prefer a single candidate push over a sequence of tiny pushes that repeatedly trigger comprehensive CI. Use short-lived milestone branches, not one branch per trivial edit.
4. Execute the full relevant gates against the completed candidate's exact SHA; parallelize independent suites (types, unit/integration, build, API, browser, security, persistence or performance where relevant). Inspect actual results. Do not cancel useful in-flight checks just to push another small change.
5. On failure, identify root causes, group coherent corrections and run the necessary exact-head gates again. Do not omit, relax or fabricate tests. Merge only with required evidence and approvals; production deployment remains separately authorized.
6. Report the meaningful delivered capability, changed areas, measured results, remaining risks and merge/deployment status. When a small isolated urgent security/data-integrity fix, release blocker or CI repair is necessary, record the reason.

**OWN-CONTINUATION-TRANSFORMATION-20261213 — binding owner clarification, December 13, 2026.** A normal continuation request (including a short request to continue) delegates sustained, autonomous progress toward the known product objective, not permission to stop after the first small change and report it as the whole cycle. Re-read the canonical roadmap, current owner decisions, GitHub state and Graphify evidence; choose the highest-value coherent milestone and carry its related implementation, integration, tests, documentation and review as far as the current session safely permits. Keep working across independent unblocked tasks when a dependency or CI gate is running, without canceling useful checks or colliding with other agents. Use staged changes when necessary and consolidate them into a reviewable candidate. Report completed product outcomes, exact verified evidence, actual limitations and next unresolved milestone, not activity or arbitrary line counts. Record every new substantive owner instruction in the canonical English ledger; routine repetitions of the same continuation command reference this rule rather than creating duplicate entries. No arbitrary elapsed-time requirement, background-work promise, invented evidence, unsafe expansion, bypassed human review, production deployment, or academic-policy change. This strengthens OWN-BATCH-DEVELOPMENT-20261210; all security, Graphify, study, identity, authorization and exact-head verification requirements remain binding.

**Owner reaffirmation, December 14, 2026.** The owner explicitly rejects the recent pattern of successive narrow patches followed by status reports as noncompliance with OWN-CONTINUATION-TRANSFORMATION-20261213. For normal continuation cycles, select a complete product capability or substantial architecture milestone, deliver the connected implementation and acceptance work, and use CI waiting time for substantive unblocked work or preparation within the same milestone. A narrow repair may be reported independently only for an actual urgent blocker or when a concrete tool/permission limit prevents further safe progress; state that limitation and what remains, rather than relabeling it a transformation. No arbitrary time promise or line-count quota; no lowering the existing security, review or release gates.

A substantial batch is measured by coherent user or architectural value, not line count. Keep unrelated work separate and changes reversible. This supersedes historical per-edit full verification or small-PR cadence only where inconsistent; the security charter and quality-first requirements are unchanged.

## Local setup and verification

Use Node.js 22 or newer and Bun. Bun is the package manager of record and `bun.lock` is the authoritative lockfile:

```bash
bun install --frozen-lockfile
bun run verify
bun run qa:full
```

`bun run qa:full` runs the integrated checks and API smoke test and reports failure if any step fails. See [local QA without Actions](QA_WITHOUT_ACTIONS_FA.md) for the isolated environment, the exact-SHA evidence format, and local alternatives.

**Test isolation:** Set `DARSCHYN_DATA_DIR` to a writable temporary directory before the database module loads. Generate fresh test-only JWT and root credentials. Never put real student records or production secrets into a command, CI file, log, or issue. The `verify` command uses isolated data and keys; it does not target production.

`bun run build` creates the verified extension ZIP under `build/extension/` and web/server bundles under `dist/`. Neither output is tracked. Historical extension files in Git remain unchanged and are not copied into the web build. On Windows prefer `bun run verify`; `npm ci` is no longer the authoritative path because the old npm lockfile was removed.

<!-- Preserve the fragment already cited by the decision log. -->
<a id="آزمون-عملیاتی-نیازسنجی-و-نسخهٔ-ساختهشده--۵-آذر-۱۴۰۵"></a>

## Historical November 26, 2026 checkpoint: production-build demand smoke test

On the validation branch, the GitHub gate ran `bun run smoke:api` after TypeScript, Vitest and the build. It launched the real `dist/server.cjs` in production mode on a local port, with a temporary database and randomly generated keys. It did not contact the VPS or use real student data.

The added scenario exercised local CAPTCHA login; synthetic profiles for two entry cohorts; form creation by a scoped manager; draft visibility and cohort isolation; publication; conditional-question validation; submission and replacement of a response; rejection of a student requesting a management report and of a limited manager requesting a private export; a permitted root report; closure of the form; and confirmation that answers and form state survive a restart. Fixture accounts were seeded in a temporary file only while the process was stopped, without changing public registration. Test data was removed afterward.

Acceptance means the entire gate succeeded on the exact SHA. Do not claim a result before inspecting the actual run. This smoke check does not replace browser testing, real SMS delivery, multi-process database migration, or a VPS health check. Roll back by reverting the PR; this change needed no data migration.

## Pull request checklist

- [ ] Document the coherent milestone, observable behavior, scope, owner decision ID, and any justified narrow-batch exception.
- [ ] If the meaning of an academic rule changed, record explicit owner approval. Do not guess general-education rules or official requirements.
- [ ] Check the diff for private information, secrets, ZIP archives, accidental files and unrelated changes.
- [ ] Record actual TypeScript, Vitest, build and API results for the exact revision.
- [ ] Cover security, authentication and database changes with negative and disk-error tests.
- [ ] Verify frontend and API separately; a successful Vercel deployment does not exercise Express.
- [ ] Update relevant documentation, `README.md`, and the decision log in English where applicable.

## When Actions is unavailable

Use a local or disposable test environment and record the SHA, commands, environment and results in the PR. The ten-part parallel test plan discussed in [PR #149](https://github.com/mohammadrezamie/DarsChin/pull/149) is historical proposal evidence; inspect the current workflow and actual checks for the exact revision instead of assuming that layout is active. Source review, Graphify and a Vercel preview do not prove that tests passed. A documentation-only PR can be merged after meticulous text and link review with an explicit record of checks not run. Security or data changes require actual testing.

## Historical Graphify note

The September 23, 2026 report used a Graphify index based on commit `61837f9`. This is historical evidence only. Confirm the current index and SHA before relying on its dependency analysis. Graphify is not a substitute for executed tests.

## GitHub authoring language

New repository documentation and PR descriptions are English. The application and its UI help stay Persian. Preserve file paths, executable commands, technical contracts, and the legal `LICENSE`. See the [publication policy](GITHUB_PUBLICATION_LANGUAGE.md).

## Mandatory Graphify workflow (owner directive, December 9, 2026)

Every development task must use Graphify for the DarsChin repository before editing. Check graph statistics and indexed commit against current GitHub HEAD; inspect affected files/symbols, dependencies, impact and linked tests as appropriate. Confirm graph findings against exact source, especially when the index is behind or edges are inferred. Record indexed SHA, queries, findings, limitations and verification in the PR; consult Graphify PR review when available. Graphify is not a substitute for exact-head tests, security checks, or human review. If unavailable, record the blocker and restore access before proceeding with code changes; do not silently bypass this requirement. Do not query or change unrelated repositories or publish private data. GitHub remains the authoritative decision log.



## Mandatory agent learning

Before any work, read the [mandatory study protocol](design/AGENT_STUDY_PROTOCOL.md), [skill toolkit](design/AGENT_SKILLS_TOOLKIT.md), and [web product design handbook](design/WEB_PRODUCT_DESIGN_HANDBOOK.md). The latest owner design authority is the [autonomy charter](DESIGN_AUTONOMY_20261212.md); preserve the separately approved brand identity. Every PR must record relevant skill paths, Graphify evidence and exact-head verification.

### VACHI transformation cadence

For the owner-approved VACHI character, choose a structural visual milestone from real render evidence. Include model, rendering, motion, regression coverage and integration consequences together, and avoid repeated micro-edit summaries. Reuse the canonical continuation decision. Keep unapproved character renders isolated; do not activate the product or merge from parent test evidence.
