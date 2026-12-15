# Active work register — December 13, 2026

**Live snapshot:** 24 open pull requests and 39 open issues, checked against the GitHub REST listing on December 13, 2026. Main was `6ced4ad9d50a2aea8cb02bd28b51fa2f17b1ae5c`. Recheck GitHub before changing any status; this register is a triage map, not a substitute for live issue state.

## Active integration candidates

| PR | Scope | Current treatment |
|---|---|---|
| #514 | Repository governance, licensed learning library, agent study gate | Exact-head GitHub Actions pass on `eaff8de`; Vercel preview is rate-limited; documentation-only diff, awaiting human merge decision |
| #506 | VAHEDCHI full-site redesign | Main product-design candidate; previous head fbae59ea passed five gates; next integration candidate requires fresh exact-head gates and owner visual approval |
| #503 | Owner design autonomy documentation | Unique autonomy charter, DEVELOPMENT, MASTER_PROMPT and historical landing supersession are included in #514; close after exact-head gates pass |
| #482 | Next-generation university companion and multiple product capabilities | Preserve unique domain features; reconcile shared UI paths with #506 before integration |
| #469 | Explicit primary selection for ambiguous legacy saved groups | Selectively reconciled into #506 candidate; keep open until successor exact-head gates and review pass |
| #432 | Transactional persistence benchmark and architecture evidence | Independent persistence work; not production migration approval |

## Product and academic PRs

| PR | Scope | Triage |
|---|---|---|
| #521 | Recover import review staging without duplicating an upload | Exact-head quality, authentication, multi-user demand and preview gates passed; review upload replay/idempotency and recovery semantics before merge |
| #417 | Distinguish zero-course responses in private demand workbooks | Compare with #416, #414, #289, and #286; preserve unique report behavior |
| #416 | Stable private student roster ordering and export parity | Compare with #417/#414 and demand roster parent |
| #414 | Reject mismatched private roster responses before rendering/export | Security/data contract; do not close without merged regression coverage |
| #289 | Private student demand roster and combined filters | Parent capability; compare downstream #414/#416/#417 |
| #286 | Aggregate demand workbook with participation, question, and dependency sheets | Preserve distinct aggregate report scope |
| #163 | Protect suggested-plan references during catalog/chart changes | Academic data-integrity review |
| #145 | Me'yar provider adapter and centralized portal configuration | Verify no false claim of live Me'yar integration |
| #164 | Public backup/key exposure security gate | Security-critical; verify source, ZIP, and historical exposure |
| #146 | CAPTCHA availability and login behavior | Verify current implementation and production prerequisites |
| #147 | Public API origin and CAPTCHA readiness | Verify live API separately; no production inference from preview |
| #148 | Historical integrated visual/auth/Me'yar candidate | Compare with current #506 and #145; do not merge blindly |
| #162 | Historical v1 integration candidate | Stale release candidate; reconcile unique changes before closure |
| #149 | Parallel quality-gate contract | Review whether current workflows supersede or still need unique test coverage |
| #161 | Stable release roadmap documentation | Reconcile with current release issue #150 |
| #137 | TakinTech-derived skill toolkit | All seven skills and the toolkit test are included in #514; close after its exact-head gates pass |

## Dependency updates

| PR | Scope | Triage |
|---|---|---|
| #333 | GitHub Actions dependency updates | Review action versions, SHA pinning, and workflow compatibility |
| #165 | Routine Bun patch/minor updates | Review lockfile and full verification |
| #100 | Vite React plugin major update | Separate compatibility review; do not merge based on version number alone |

## Canonical issue map

| Area | Issues |
|---|---|
| Brand and full-site design | #505, #481, #423, #294, #142, #31, #26 |
| Student journey and registration | #421, #153, #152, #141, #32 |
| Department planning and demand | #502, #501, #418, #287, #154, #138, #30 |
| Persistence and schedule correctness | #431, #433, #157 |
| Authentication, security and API readiness | #484, #155, #40, #33, #16, #4, #2 |
| Stable release and pilot acceptance | #150, #151, #156, #158, #159, #160, #11 |
| Preview hosting and operational constraints | #24, #23 |
| Repository governance and mandatory agent study | #520 |

## Repository structure audit

The current root inventory contains 22 files, primarily required toolchain, runtime and deployment entrypoints. See [root-file audit](ROOT_FILE_AUDIT.md). Keep generated extension output and unresolved metadata in place until their consumers are verified; no blind moves or deletions.

## Recently merged into main — December 13, 2026

| PR | Delivered capability |
|---|---|
| #515 | Use evaluated chart assignments in student eligibility reports |
| #516 | Clarify schedule confirmation when the save response is lost |
| #517 | Add an independent mixed-calendar schedule oracle |
| #518 | Recover an unconfirmed manager draft edit without replaying it |
| #519 | Preserve empty edge columns through authenticated imports |

These five PRs are merged into main; their changes are not outstanding work in the active PR queue.

## Closed overlapping navigation candidates

PRs #475–#478 were closed as independent integration paths after their consolidation into #482. Their branches and history were retained. This is not a claim that #482 has passed its current combined gates or is ready to merge.

## Triage rules

- Maintain one active integration PR per overlapping scope. Preserve unique code, tests, and decisions before closing duplicates.
- Compare exact changed files and blobs, not titles alone. A path appearing in a successor does not prove its behavior was preserved.
- Keep security, academic integrity, persistence, and real-use blockers open until their acceptance evidence is verified.
- Keep the current owner-approved identity fixed. Historical palette, mascot, and technology proposals are subordinate to current owner decisions.
- No repository rename, branch-history rewrite, production deployment, DNS change, live data migration, or academic-rule change is authorized by this register.
- New GitHub-facing documents are English. Existing Persian records remain historical where policy permits; new decision entries are English.

## December 13 continuation clarification

- OWN-CONTINUATION-TRANSFORMATION-20261213: sustained milestone execution, no micro-edit/status-report loop. Canonical source: [owner ledger](../OWNER_DECISIONS.md), [agent contract](../../AGENTS.md#sustained-transformation-on-every-continuation).
- #506 candidate `af0be92`: main quality (1,740 tests), authentication, multi-user demand and browser preview all successful at this exact head; staged catalogue successor `93ab9aa` remains unverified. #522 was integrated into #506 only, not main.
- #514 prior `f723d27` all five observed workflow runs successful; this policy update requires new exact-head evidence and human review. Keep #506 and #514 distinct until conflicts are reconciled; do not silently close unique work or deploy.

## Staged product/governance reconciliation — December 13

- Product head `51c1c2cb` follows `79c19552`, whose main quality, auth and multi-user demand checks passed but three of four browser product cases failed. The recovery candidate must prove actual catalogue navigation, confirmed step and reload persistence; no failures hidden.
- Governance head `1205c7e9` passed all four observed gates. This staged integration has two parents and preserves all 33 governance-only paths, 23 identical shared blobs, and reconciles the five differing shared files (AGENTS, README, INDEX, historical owner ledger and learning sources). The English canonical decision ledger now indexes the full redesign, audience and phase-one decisions; archived entries remain intact.
- Staged integration is not a main merge, production deployment, visual approval, or a request to cancel ongoing candidate CI. Verify its exact head and human review before adoption; keep both existing PRs until their unique work and evidence are incorporated. Graphify matched main `6ced4ad9`; governance document relationships were verified using exact source and links, not inferred from static code graph.

## Next staged capability — department offering planning

- Exact #482 source `dd1bf3d7` has 128 changed paths, 26 shared with the integrated design and 102 unique; 13 commits behind main `6ced4ad9`. Three #482 paths overlap intervening main (`browser-demand-smoke`, `browser-preview-smoke`, `ImportOfferingsModal`). Its quality and browser gates failed; do not merge wholesale.
- First semantic extraction: department resource/draft planning, suggestions and synthetic management UI. Preserve #482's domain/test/docs provenance; no live grants, routes or academic rules. Other #482 capabilities remain independent, including cohort allocation, student workbench and verified teacher evaluation. See [integration notes](DEPARTMENT_PLANNING_INTEGRATION.md).

## Cohort allocation extraction — December 13

- Exact department parent `67eabc05` passed all five distinct gates, 1,800 tests and all four browser jobs. #514 closed as superseded, not merged to main; #506 retains governance ancestry.
- Extract #482 intake allocation as the next coherent capability, retain original tests and historical milestone, add exam-complete proposal selection, bounded batch preview and revalidated local CSV handoff. No new API or real role grants. Remaining #482 student/teacher/registration work stays open. See [integration notes](COHORT_ALLOCATION_INTEGRATION.md).

## Verified intake allocation and next management polish

- Exact cohort head `1e90a429` all five distinct gates green, 1,814 tests in 241 files; four browser environments including synthetic 400-entrant batch and CSV workflow. Continue #482 extraction separately.
- Visual inspection of department parent artifact 16663431278 motivates compact management header and accessible demo disclosure; drawer resize/keyboard ownership correction staged with its own regressions. No new permissions or production deployment.

## Management gate recovery — December 13

- Exact `ea293194` failed legacy inline-source shortcut guard and one Firefox cold student route; study/auth/demand and three browser jobs passed. Repair follows the actual extracted helper and uses a fresh synthetic document for fixture transitions; no runtime changes or dropped behavioral assertions. Teacher comparison staged separately while recovery gates run.

## Teacher comparison and evaluation extraction — December 13

- From #482 `dd1bf3d7`, stage the teacher-choice reviewer, search and filters, readiness summary, actual class/exam fields and read-only conflict advisory, with regression tests and semantic product styling. Preserve existing queue interface and all mutation handlers; #469 ambiguous-primary repair remains independent.
- Bring the verified teacher evaluation domain and tests as an unmounted proposed contract only. No real attendance source, role grant, campaign persistence, rating endpoint or publication. Legacy synthetic ratings unchanged. See [integration notes](TEACHER_WORKFLOW_INTEGRATION.md). Recovery parent `8793816a` requires its own gates before advancing the staged successor.

## Ambiguous legacy primary recovery — December 13

- Selectively reconcile #469 754f500e (35 commits behind main) into the current #506 student workflow; do not merge its older queue wholesale. Preserve the successor's partial eligibility-report and quick-copy state.
- The queue must not invent a primary code or group. Known ambiguous-course marks are invalidated, unrelated unresolved marks remain preserved, and explicit eligible repair keeps displaced groups as ordered fallbacks. Weekly review shows all saved groups and warns when the primary is unresolved.
- Current candidate requires all five exact-head gates and human review. Keep #469 open until its unique work is confirmed in the successor. See [integration notes](PRIMARY_SAFETY_INTEGRATION.md).

## Release qualification evidence — December 13

- Exact deployment candidate 86b8741 passed all six required gates (1,921 tests). Integrated SMS/OTP/session candidate eedf660 passed quality (1,932 tests), authentication and study at initial observation; remaining gates require exact completion.
- The next staged release qualification package reconciles the six CI requirements and independently records operational and visual acceptance. It adds a fixed public GitHub PR/head/base observation, not a deployer or merge authority. See [release readiness](../VAHEDCHI_RELEASE_READINESS.md). Keep #506 as the sole integration PR and #150 plus its real-use blockers open until acceptance. No production authorization.

- Security candidate eedf660: all six gates successful, 1,932 tests. Integrated release evidence candidate fc505ae; quality failed at TS8010 in the JavaScript test fixture, before execution. Correct the file syntax without changing assertions and extend the disposable API smoke with bounded parallel student/manager/guest read checks; no live load or production claim (#158). Keep the exact new gate pending until verified.

- Parent 252b31c verified all six gates, 1,945 tests and 64/64 synthetic read assertions. Add same-version student write contention, independent peer commit, scoped receipts and durable restart/replay checks to the production API smoke; two new HTTP regression cases. No migration or policy change (#153/#157/#158). New exact-head evidence required.

- Parent 709cb35 quality passed 1,947 tests, bundled concurrent guarded writes and restart/replay proof. Stage production listener/SMS dispatcher drain, explicit exit-status acceptance and six lifecycle regressions while remaining parent gates run (#40/#157/#158). No actual server stop or provider contact.

- Parent 66b1311 verified six gates and 1,961 tests. Review locked public SMS SDK 1.0.2 contract; replace unbounded report HTTP reader with shared fixed-origin transport and eight synthetic regression tests. No provider traffic or dependency update; #33/#155 remain open.

- Parent 4e9f15d verified all six gates, 1,969 tests. Reconcile #482 student course discovery and registration readiness into #506 current UI; preserve existing saved-choice, eligibility and ambiguous-primary boundaries. See [student discovery integration](STUDENT_DISCOVERY_INTEGRATION.md). New exact-head browser/quality evidence required; #482 remains open.

- 8d48edc failed quality (two obsolete source-string assertions), demand and preview (obsolete textbox locator); auth/research/study passed. Correct existing test contracts without removing task assertions and harden queue copy/refresh/missing-course boundaries in the successor. Retain all six gates and #482 review.

- f60b72e passed five of six gates, quality 1,981/1,982 (stale optical-control source assertion). Correct assertion, add catalog lifecycle scope and read-only refresh, preserve query and saved plan; verify both existing student workspace paths. Exact successor QA pending.

- Parent b1239d3 passed all six independent gates, quality 49162643676 (1,984/1,984 tests, 267 files; build/API smoke). Selectively reconcile #414/#417 private roster response contract and separate zero-course XLSX sheet, including expanded filter/group validation and synthetic browser rejection/recovery. #416 sorting and #286 aggregate workbook expansion remain separate. Graphify 13280a3a matched main; exact read/export routes, workbook, existing tests and historical commits inspected; baseline skills and security policy reviewed, previous UI study applies. No scope/permission change, deployment or closure. New exact-head CI required.

- Parent 6a0a108 quality 49163584284 passed 1,989 tests in 268 files, typecheck/build/API smoke; auth and study green, other gates initially running. Selectively integrate #416 stable private roster order before pagination, shared export/demo sort and search/primary-order response validation. Graphify 13280a3a matched main; exact current and historical report code and route schemas inspected, baseline skills and study protocol reread. No live data or deployment; #286 remains separate.

- Parent 5a8733f quality 49164045119 had 1,993 passing / 1 failing: new grouped export assertion expected one row per historical response, not one row per requested course (or zero-course sentinel). Correct expected multiplicity without altering export behavior. Reconcile #286 five-sheet aggregate workbook and preserve private/term outputs; validate optional sections and leave whole-cohort participation unknown. Graphify 13280a3a matched main; exact report/workbook sources, SDK-free ZIP writer and CI logs reviewed; baseline skills reread. Exact-head tests pending, no deployment.

- Parent 9770d80 quality 49164574060 passed 1,997 tests in 268 files, build and API smoke; auth/study green at initial review. #163 historical saved study-plan-draft persistence path is absent from current tree; do not resurrect that subsystem without a product decision. Adapt the reference-protection principle to actual student plan priorities/wishlist and historical response/chart references. Align catalogue and eight curriculum mutations with existing visible-replacement persistence semantics; malformed assignment track values rejected, six new synthetic regressions. Graphify 13280a3a matched main; exact current/historical routes, DB and tests reviewed. Exact-head QA pending; no migrations or deployment.

- Parent 34585a3 passed six exact-head gates, quality 49165054131 (2,003/2,003 tests in 268 files, build/API smoke). Harden actual offering references and three offering writes plus import mapping/audit mutation with visible-replacement semantics; six synthetic regressions. Graphify 13280a3a matched main; exact offering/import/plan source, existing tests, four baseline skills and governance references reviewed. Demo cleanup remains distinct; no production action or migration. New exact-head QA required.

- f1a0951 quality 49166059867 passed 2,009/2,009 in 269 files; five gates green at checkpoint, relational running. Full-tree comparison main: 434 changed blobs (297 added, 137 modified). Shared server/demo offering guard and explicit removal behavior, updated previous conflicting demo regression, five additional cases. Record weighted 77% subjective v1 engineering estimate and actual operational blockers in VAHEDCHI_RELEASE_READINESS.md. Graphify main matched; exact source and four baseline skills inspected. No deployment.

### Integrated student catalogue and private roster keyboard recovery — December 14, 2026

Parent `ff293ffadc9a25383b5fa05029f8cac14a75d75c` against main `13280a3a8305c80749040b989dd471308da30f72` passed six CI workflows (quality 49166660036, auth 49166660025, demand 49166660026, preview 49166660023, research 49166660027, study 49166660024). The quality log confirms 2,014/2,014 tests in 270 files, typecheck, production build and bundled API smoke on merge SHA `f3adfb7a21a529c10535139691806b6a62d1f6f4`. The draft was 146 ahead/0 behind; GitHub reported 438 changed files, 18,851 additions and 1,043 deletions. No human review approval; Vercel rate limited; ruleset listing empty (other protection unverified); Graphify PR review allowance exhausted until January 1 UTC.

Integrate the two apply-ready, locally reviewed patches from [private roster focus review](https://github.com/mohammadrezamie/DarsChin/pull/506#issuecomment-7680773243) and [catalogue search review](https://github.com/mohammadrezamie/DarsChin/pull/506#issuecomment-7681262091), checking every hunk against the exact candidate. Student catalogue recognizes listed course/group combinations and actual copyable codes, Persian digits, whitespace-only queries, and restores search focus after filter reset. Manager private roster preserves keyboard focus on a non-sensitive results heading during page changes and retry while continuing to withhold stale rows and export actions. Integrate the catalogue browser regression and add a real keyboard Retry focus assertion to the existing multi-user demand smoke. No new dependencies, permission changes, academic changes, live data or deployment. Prior local evidence applies to the reviewers' patches only; the combined new candidate requires all six fresh gates and actual visual review. Graphify symbol searches for OfferingsList and DemandParticipantReport match main, not the candidate; exact candidate source and prior patches reviewed. Baseline quality/security and UI skills read (frontend design, product design, modern web, web interface audit, visual QA, DarsChin visual design, mobile accessibility, browser QA, international typography); apply stable native focus, precise mixed-script search, task-first controls and unchanged privacy. Revert this commit to roll back.

- December 14: extend the direct-systemd release gate with opt-in read-only filesystem metadata and exact-SHA symlink checks, cross-environment alias rejection and repeated layout observations; bound and validate loopback JSON and cache policy, sanitize transport failures. Six focused synthetic tests with actual temporary directories and failure fixtures. Graphify 13280a3a matched main (2,864 nodes, 7,716 edges); deploy-target neighbors linked existing tests; exact server health/fallback, target config, gate and tests reviewed. Baseline quality/security skills reread. No runtime application, permissions, VPS, credentials, data or deployment changes. New exact-head CI and authorized staging review required. See [release readiness](../VAHEDCHI_RELEASE_READINESS.md). Rollback by reverting the single commit.

- December 14: extend the release CI diagnostic from run-level status to exact job/required-step evidence (12 expected jobs across six workflows) with final run/PR re-observation; separate review, staging filesystem and production systemd/filesystem/HTTPS declarations. Ten additional synthetic regression cases. Graphify 13280a3a matched main; candidate-only check-release-ci.mjs was not indexed, main quality workflow graph and exact six candidate workflows, actual prior job metadata and tests inspected. Baseline quality/security skills reread. No runtime, workflow privileges, real credentials or production changes. Read-only evidence does not establish exact merge tree or artifact contents. Roll back by reverting the single commit; fresh CI required.

- December 14: explicit logout with a signed expired bearer and independently valid matching refresh cookie; atomic refresh-row cleanup for logout, password change and OTP recovery. Five synthetic HTTP regressions; no broad authentication exception or new session grant. Graphify 13280a3 matched main; auth route neighbors, exact middleware, refresh storage, AuthContext and persistence boundaries inspected; baseline quality/security skills reread. Exact-head tests pending; no live identity/provider or deployment. Revert source only for rollback.

- December 14: bind any supplied signed bearer to its independent refresh account/version; preserve cookie-only compatibility. Add three synthetic HTTP cases and extend the existing real browser authentication gate for true expiry, interrupted renewal, retry and expired staff logout with unchanged Root session. Consolidate with the prior staged revocation/cleanup commit before the next CI batch. Graphify 13280a3 matched main; exact auth route/middleware, refresh store, AuthContext, browser smoke and tests reviewed; baseline quality/security and browser QA skills reread. No live credentials, new dependency, UI, production or role change. Fresh exact-head CI required. Revert the two source commits as a unit if necessary.

- December 14: preserve unreported saved teacher alternatives and their relative slots during a visible reorder; expose missing priorities and explicit removal of unselected alternatives, restore course-header keyboard focus. Four domain tests, one component regression and extended synthetic browser journey; no relaxation of the server plan scope/eligibility validation. Graphify 13280a3 matched main; exact student flow, route, demo and tests inspected, baseline and nine UI skills reread. Exact-head tests and visual acceptance pending. Rollback by reverting the source commit.

- December 14: distinguish historical fallback retention from new references on the authenticated, version-guarded plan write. Preserve same-course missing/inactive preferences without allowing new, restored, foreign or selectable stale IDs; selected-offering eligibility unchanged. Three synthetic HTTP regression cases and separate scope validator. Graphify 13280a3 matched main; exact student route, schemas, repository and durability tests inspected, baseline quality/security skills reread. No UI, role, academic, dependency or production change. Prior quality 2043/2043; Chromium desktop browser install failed on external apt HTTP 403, not product assertion; exact failed job retried. Fresh successor CI required. Roll back by reverting source commit.

- December 14: owner reaffirms sustained transformation after repeated narrow progress reports. Updated canonical policy and development guide; coordinated interactive landing milestone, actual fixture timetable, feedback, role-specific route links, responsive layout, private bounded VACHI reaction and browser/unit regressions. Parent guarded fallback continuity preserved. Graphify 13280a3 matched main; exact landing, header, planner, private presentation, route guards, demo fixture and browser scripts reviewed; baseline/UI skills and relevant pinned interface guidance consulted. Full upstream repeat reading and rendered human review not claimed. One coordinated candidate, no production activation. See [commercial redesign](../VAHEDCHI_PRODUCT_RESET.md). Revert this source commit to roll back the landing slice; keep prior fallback commit separate.


- December 14: coordinated account-entry transformation across Login, Register, ForgotPassword, FirstLoginPassword, shared shell, CAPTCHA and native password/step controls. Synchronous request lock, localized phone/OTP input, secure correction/retry, pending-state protection, consistent manual theme and route navigation. Graphify 13280a3 matched main; baseline/UI skills consulted; exact source and tests read. New four unit cases and actual browser checks; no changes to server grants, live provider, production or academic policy. Exact-head tests required; rollback single source commit.


- December 14: extend account-entry slice through first-profile dialog: named dependent selects, native track checkboxes, explicit stale preference cleanup, draft review, modal containment/focus return and pending-save dismissal protection. Real browser regressions add keyboard toggles, focus, pending duplicate login and localized recovery code. Graphify 13280a3 profile modal linked StudentDashboard, types and API; pinned dialog guidance read, existing custom optical frame preserved. Consolidated successor with the account-entry source commit for one coordinated CI batch; no server or academic changes. Actual rendered acceptance pending.


- December 14: final entry integration removes duplicate public-home navigation in the product account shell and uses the approved mark; the third-party challenge follows the user's chosen light/dark mode instead of automatic OS theme, resetting its token on renderer change. Retain the independent keyboard teacher-priority patch from #506 comment 7682202351 (four exact context-checked hunks), with focus on the stable course header and preserved existing server validation. The peer's older local results are not successor evidence. One coordinated candidate, no new dependency, no real provider or production action. Live Turnstile and visual acceptance remain unverified.


- December 14: owner explicitly directs immediate phase-one completion, testing and publication. Current tested head 1c1ac175 passed all six gates, quality 2055/2055 in 272 files; Chromium artifact 16702594994 actual public/private landing and actor reviewed. Exact-head Vercel synthetic preview deployment dpl_c5K49WxC3Cz1wdjKMMmM1hkGzqV2 READY. The new coordinated release-preparation slice adds an opt-in real-service build, preserves installed app identity/routes, excludes demo and private render, and extends the actual auth gate to verify both build modes. Product-only portrait cues now keep the same solved fox and materials rather than switching to a legacy research avatar; calmer face and overlapping locks, original identity retained. The unapproved portrait stays private pending visual acceptance. No VPS, real data, provider or DNS change. New CI and actual operational staging remain required. See landing finish record.


- December 14: owner rejects Vercel candidate 227057f (owner estimate 10–15 percent visual completion) and directs full visual rebuild. Prior 2059/2059 in 273 files and all six exact-head workflows passed; Vercel dpl_Hkfq4Wgm8AiErw6rUkKhyyjabSHw READY is preserved as rejected visual baseline. Operational release held. Read-only inventory of seven other owner repositories; six nonduplicative original scoped adaptations, exact provenance and overlap audit. No writes to any external repository. Next source commit contains first replacement composition; no visual acceptance claimed.


- December 14: first replacement Semester Studio composition: warm paper/violet day and plum night tokens; new hero layout with the existing coded VACHI visible in explicit synthetic draft, separate interactive timetable with live cue, editorial capabilities, revised header and single global footer, shared auth and workspace surfaces and bounded student guide. Operational build excludes draft actor; no permission/data/academic change. Exact palette pairs measured; new browser and SSR regressions required. This is an initial replacement candidate, not rebrand completion; prior rejected tested preview retained. No production promotion.


- December 14: extend SSR/preview boundary, original skill provenance and browser acceptance for Semester Studio, preserving all prior academic and authorization tests. Draft VACHI renders on the student overview only, not compact task routes or management; footer has one safe-area-aware mobile-dock clearance. Actual cue, footer links, both themes, four widths and prior task checks retained. No completed fresh CI or visual approval claim.


- December 14: after the initial Semester Studio rebuild head 34e941d completed all six gates, extended the internal weekly planner with actual visible-interval union, seven-day time bars and independent daily/weekly viewing on desktop. Reused the accessible day agenda and exact-minute ruler, preserved off-grid and print coverage, and added meaningful conflict text and scoped per-course tones. Four unit/SSR cases and browser fixture cover overlap, omitted times, keyboard navigation and unchanged plan. Graphify 13280a3 linked SchedulePlanner to shared conflict domain and exports; exact candidate source reviewed. Applied new data-presentation/art-direction/design-debt skills. No new dependency, permissions, academic rules or production changes. Full CI and rendered review pending.


- December 14: connected management workspace redesign replaces product overview cards with role-filtered operation tasks and grouped actual data, preserving legacy rendering, existing navigation authorization and retry. Verified exact AdminDashboard scope and stats; Graphify main neighbor evidence and new data-presentation skill applied. Three tests plus actual browser navigation/metric checks; consolidated with week workspace for one CI batch. Human visual review and physical devices still pending.


- December 14: first timetable/operations exact-head quality attempt at c55315e ran 2,070 tests, 2,069 passed; one historical SSR assertion expected the short-class disclosure class to start with `hidden`. Restore that existing markup contract without changing the assertion. First product-browser failure occurred before the new fixture: fresh demo is volatile until a confirmed write. Move the entire new week scenario after existing teacher-journey acceptance materializes the synthetic store, retain the original checks, and assert the isolated student identity before modifying the fixture. No runtime data/authorization change. Requalify exact head.

## December 15 — department scheduling expansion

- Owner requested read-only review of University Course Scheduler. [Cross-repository plan](../DEPARTMENT_SCHEDULER_CROSS_REPO_PLAN.md) is the extension register under existing #418, #138, #501 and #502. Preserve existing department, cohort and evaluation implementations; proposed sequence prioritizes usable manual workflow before optional optimization. Source repo untouched. Planning only; no new release blocker, policy activation or production permission.

## December 15 — non-overlapping student recommendation work

Owner redirected continuation away from overlapping University Course Scheduler work. Prioritize student-specific and curriculum workflows; keep existing department work intact. Course-first recommendations preserve engine priority but expose actual eligible/ineligible group alternatives, use any saved group to identify course selection, block duplicate or unresolved IDs and writes during stale analysis, and route existing-group changes to the established plan editor instead of silently creating another primary. Show downstream paths as dependencies, not guaranteed eligibility; unknown enrollment remains unknown. Existing legacy view/filter and server mutation contract preserved. Graphify RecommendationsPanel resolves on stale main 13280a3, linked StudentDashboard; exact source and tests read. Three focused tests and actual browser disclosure/identity checks. Parent 10047163 gates pending at inspection; no claim of success. Existing 37-entry skill catalog unchanged. No source repository changes, academic policy change, new dependency, deployment or main merge. Exact-head tests and visual review pending.

## December 15 — student basket batch and coverage

Parent adb41e69 passed main quality (2,151/2,151, 289 files), auth, demand, research and corrected study; Firefox desktop browser failed at the guided step URL wait after recommendations passed. The browser test now explicitly observes each intermediate route and current confirmed milestone before the next action, preserving all final assertions; race hypothesis, not a proven runtime fix. Student-specific batch addition: explicit local checkboxes and review, preserve saved IDs/order, no automatic selection or deletion, reject changed catalog/basket, one existing server-authorized save. Show actual saved course group coverage, distinguish missing/unknown, use same course-first presentation on product standalone basket and guided flow. Graphify StudentWishlistBuilder resolved at stale main 13280a3, linked registration and dashboard/tests; exact source reviewed. Two focused domain tests and browser cancellation check. Existing 37-entry skill catalog unchanged. No department scheduler changes, new dependency, official registration, deployment or main merge. Exact-head tests pending.

## December 15 — exact-chart informational progress and batch repair

Parent 6e3d089 failed typecheck/browser parse due to duplicate block-scoped browser test variable batch. Rename only the new wishlist locator, retain all existing checks and add actual saved batch confirmation for the math2 fixture. Auth, demand, research and corrected study passed; previous Firefox journey race not yet verified. Add separate informational exact-chart progress computed in live academic-limit response and synthetic demo; distinct active courses, pinned archived versions, common-assignment precedence, selected track only, explicit common-only scope and fail-closed missing/conflicting catalog. No changes to effective limit or final-semester policy. Present in student records and header, suppress stale details, distinguish chart-list coverage from graduation requirements and elective quotas. Four focused tests plus browser evidence. Graphify PassedCoursesManager resolved at stale main 13280a3, linked dashboard and API; exact sources reviewed. Existing 37-entry skill catalog unchanged. No overlapping department scheduling changes, dependencies, official degree audit, deployment or main merge. Exact-head tests pending.

## December 15 — manual registration queue identity and wayfinding

Parent 3ef08c9 passed main quality (2,157/2,157, 290 files), authentication and study; other gates pending at inspection. Extend independent student manual queue: quarantine missing/repeated offering report identities without guessing a course, reject placeholder group and source codes, retain other eligible courses, lock ambiguous alternative promotion and refresh full profile context on rule/history reads. Add read-only state filters and next-course/code/group focus card; sorting still uses the entire queue and does not change hidden ranks. Existing local manual marks, explicit official-portal verification and server mutation contract retained. Four focused tests; exact candidate gates pending. Graphify RegistrationLaunchpad resolved at stale main 13280a3, linked queue/progress/registration flow and tests; exact source reviewed. Prior 37-entry skill catalog unchanged. No department scheduler changes, new dependency, official registration, main merge or deployment.

## December 15 — curriculum logical editing and scope review

Parent 15b361a passed main quality (2,161/2,161, 290 files), auth and study; other gates pending at inspection. Earlier 3ef08c9 browser failure on all four targets was traced to test locating a progress card under its sibling section-title header; locate the actual noncompact records card without skipping any assertions. Add a scoped read-only curriculum review with distinct course count, per-semester list credits, missing/duplicate evidence, structural errors, AND/OR-aware prerequisite semester advisories. Render nested stored rules with actual parentheses and operators instead of flattening. Draft manager can create a single course or one flat AND/OR group of up to twelve distinct in-scope sources, preview expression and structural validation; authenticated existing API remains authoritative. No editing nested existing expressions, change to publication policy, or invented degree requirements. Five focused tests, existing Graphify AdminCurriculumBuilder impact at stale main 13280a3, exact code inspected; previously studied 37-entry skill catalog unchanged. No overlapping department scheduling changes, dependencies, production deployment or main merge. Exact-head tests pending.

## December 15 — read-only curriculum version comparison

Parent ff447b9 passed main quality (2,166/2,166 tests, 291 files) and study; other gates pending at inspection. Add independent exact-five-dimension chart version comparison in manager's chart workspace: explicit baseline and two fresh full-detail reads, exact version/status/scope receipts, reject malformed or duplicate active assignments, ignore regenerated record IDs and AND/OR operand order, preserve grouping, rule multiplicity, scope and notes. Distinguish added/removed active course-track links, changed classification/semester/category override, and added/removed prerequisite/corequisite clauses. UI never writes, has request-sequence and context stale-result guards, and does not change activation controls or permissions. Scope limited to current full-detail API (not contextual retake rules, historic catalog snapshots or degree audit); no atomic snapshot claim. Five focused tests. Graphify AdminCurriculumBuilder resolved at stale main 13280a3, exact source reviewed; prior 37-entry skill catalog unchanged. No overlapping department scheduling changes, dependencies, official policy changes, merge or deployment. Exact candidate tests pending.

## December 15 — independent successor SQLite student-plan boundary

Owner permits V1 agent reciprocal evidence here; successor may inspect University Course Scheduler only read-only. V1 main 0724ed7a and reciprocal #533 cdd6465 inspected; global term/workspace/file/delegation belongs to V1. Do not duplicate its planner or scope service. Successor #506 parent 6f0154d passed 2171/2171 tests, 292 files and all six distinct gates (study push race failed, corrected study passed). Add isolated Node SQLite reference adapter using same canonical JSON guards and outcome types as existing PostgreSQL research, actual STRICT schema and scoped transaction for plan/receipt/audit; independent connection concurrency, retry, stale/conflict, scope and term/session revocation, audit rollback and reopen probes. Shared types/semantics support future Laravel Rust port; no framework claim, no actual login or academic authorization beyond synthetic group fixture. Existing production JSON and PostgreSQL research behavior unchanged; no importer, source DB, UI, deployment, dependency, V1 write or main merge. Graphify 03dc81a stale against main ae4cdf6; exact branch reviewed. Previously studied 37-entry skill catalog unchanged; reread quality/security/live-state and component/performance guidance. Candidate exact CI required.

## December 15 — student plan baseline and legacy receipt preservation

Parent cc0d162 exact CI had no returned runs at inspection; previous 6f0154d remains last verified head (2171 tests and six distinct gates). Read-only Scheduler main 35246fa and global term/delegation contract reviewed; no overlapping V1 work. Extend actual isolated successor SQLite schema with private legacy receipt archive, import order and baseline manifest; use explicit identity-only source projection, exact existing target actor IDs, canonical complete plan payload, historical unknown fields, optional absence and ordered selections. Preserve old opaque request/version hashes separately; do not fabricate historical revision numbers or replay them as new operations. Same baseline retry succeeds only before new writes and after digest reconciliation. Reject malformed, duplicate, orphan, foreign, nonempty/mismatching targets; transaction rollback and post-write unsafe rollback refusal. Five real SQLite migration probe groups in existing workflow, including tampered receipt index versus preserved payload. No live importer, real records, auth mapping, V1 writes, deployment or new dependency. Graphify 03dc81a stale against main ae4cdf6, exact plan source reviewed; previous skill catalog retained. CI pending.


## December 15 — post-import student-plan continuity reconciliation

Continue #506 only; no work in the standalone V1 scheduler. Exact parent 538468e contains the isolated migration reference. Graphify 03dc81a (2,864 nodes, 7,716 edges) resolves StudentPlanReceipt and DatabaseSchema; SQLite branch-only code is not indexed, and inferred impact tests are unresolved. Inspect exact migration, schema, repository, probe and relational workflow. Add a read-only reconciliation transaction against the explicit original projection after new writes: verify manifest/order/legacy archive, current payload and immutable plan identity, contiguous per-scope numeric receipts and exact audit pairing, no legacy operation reuse, last request hash and preserved unchanged historical plans. Return counts only; no real records, identifiers or payloads in output. New tests cover mixed new/imported scopes, restart, incorrect original projection, valid-looking tampered latest payload, missing audit/receipt chain and altered archive/index/manifest. Older numeric request contents cannot be independently reverified from hashes; no safe live rollback, production migration, account mapping, academic validation, framework port, or visual acceptance claimed. Existing workflow already invokes the expanded probe; no CI privilege or dependency change. Catalog 2026-12-14-r1 retrieved; quality/security, live-state, data-presentation and design-debt guidance applied to read-only checks; UI, motion, fonts, browser and discovery guidance not applicable to this isolated research slice. Full-catalog declaration subject to review; no claim of exact-head execution until observed. No V1 write, main merge or deployment.

## December 15 — consolidated main-synchronized redesign and successor research candidate

Stacked #572 head 5ce2207: quality verified 2173/2173 tests in 292 files, production build and isolated API (run 49579106592, tested integration checkout b9d44c05); Firefox desktop and Chromium mobile browser reflow/keyboard tests passed (run 49579106787, artifacts 16898184342 and 16897459380). Other two browsers pending at initial observation. Corrected exact-head study passed. Main sync c6cc475 preserves both main-side documentation changes, including every reciprocal V1 entry, and the successor's distinct cross-repository plan. Main f16cece is an ancestor; no canonical branch changed.

Reconcile #570 at 24eda739 (all three targeted gates passed) into this review-only integration branch. Full recursive three-way blob/mode inventory against common 330711c: 15 research-only files, five shared SQLite files with reviewed line differences, two already identical files (relational workflow and PostgreSQL repository). Use exact qualified research blobs for all 20 changed paths: shared schema source digest, stronger conservative uncertain-COMMIT behavior, all previously added probes, deterministic checkpoint and physical backup handoff, locked Laravel Rust crate, numeric oracle, advisory and license metadata qualification. No duplicate adapter and no replacement of production JSON/API. Preserve all unrelated redesign and peer work. Extend existing public-source guard to Rust source and Cargo.lock, deny generated research targets and database/sidecar paths; add tests, ignore rules and repository map. No new dependency versions, production runtime, permission or academic change. Prior scan has zero findings and complete license metadata for 369 locked entries, including 16 legacy formats, but manual license acceptance is still required. Graphify 03dc81a stale, SqliteStudentPlanRepository unresolved; exact overlapping source, workflows, guard, tests and complete trees inspected. Previously studied 37-entry catalog 2026-12-14-r1 retained. Final integrated gates and human review remain mandatory; no production deployment or V1 writes. Do not separately merge #506/#563/#570/#572 as competing candidates after integrated review.

## December 15 — student course discovery and basket review

All 14 gates passed for #573 at 6287cfb; all seven passed for #574 at dfee2601 (2,175/2,175 tests, 292 files, verified integration checkout 05148d0; WebKit run 49581271374 confirms native modal interaction). Preserve this evidence; new head needs new tests. Expand #574 in the same student UX scope: explicit recommendation/semester/name sorting, keyboard-focusable course and saved-basket review destinations, full wrapping Persian course names, distinct labelled scroll regions and a wider desktop discovery column. Keep search, filters, counts and sorting read-only with explicit reset, existing additive batch semantics, catalog scope, saved ordering and academic authorization. While analysis refreshes, do not rank by stale recommendations, show stale recommendation copy, or report a stale academic limit; neutral presentation falls back to chart order, and saved choices remain unchanged. Unit tests cover deterministic sort, source immutability, search/selection and refresh fallback, static evidence covers refresh guards, browser checks actual sorting, focus and unchanged plan across existing mobile/desktop matrix. Graphify 03dc81a stale, StudentWishlistBuilder resolved to StudentDashboard, CourseRegistrationFlow, catalog search and linked tests; exact source and tests inspected. Prior full 37-entry catalog 2026-12-14-r1 studied, data-presentation and live-state guidance revisited. No V1 writes, deployment, dependency, academic policy or account change. No final visual acceptance inferred from test results.

## December 15 — teacher freshness and report identity qualification

#574 13ab65c: 2,178/2,178 unit tests passed, all four browser jobs failed at the same exact-name sort-control locator (49584446231). Correct the native control's explicit accessible name, assert the real combobox role/name; no test removal, timeout increase or force. Extend teacher review: analysis refresh disables mutations, suppresses stale readiness and timing conclusions, retains saved group identity and hides old smart-schedule results while refreshing. Duplicate offering identities are excluded from teacher choices and primary coverage, with an explicit incomplete-report warning; saved IDs stay untouched, queue and schedule mutation controls are locked for duplicate reports. Authoritative server and existing saved-plan persistence unchanged. Add regression cases for refreshing and duplicate saved primary. Graphify 03dc81a stale, CourseRegistrationFlow resolved to StudentDashboard, StudentWishlistBuilder, RegistrationLaunchpad, SmartScheduleBuilder and linked tests; exact source and tests read. Previously studied 37-entry catalog 2026-12-14-r1, live-state guidance revisited. No V1 writes, deployment, new dependencies or academic policy change. New exact-head browser evidence required.

## December 15 — manual registration queue continuity

#574 6dd9ece passed all seven distinct corrected checks (2,181 tests, verified checkout fe578215; four browsers in run 49586576405, corrected study 49586618721). Keep exact prior evidence. Extend manual registration queue: a stable fallback slot projection preserves rank across missing, duplicate and foreign group rows; uncertain identities never present an actionable replacement. A complete course/offering/group/code identity is required for copy and a visible manual mark or dependency proof; existing local marks are retained across temporarily incomplete reports, not promoted to confirmed enrollment. While analysis refreshes, do not prune marks or reorder saved priorities; suppress stale previous-context rule and history snapshots immediately. Exact current context and rules must be verified before adding a new mark; cancellation remains possible for an existing complete mark when appropriate. Keep saved plan untouched, no automatic official registration, new policy or persistence migration. Regression coverage: identity, dependency, unknown fallback rank, incomplete report and render controls. Graphify 03dc81a stale against main f16cece; RegistrationLaunchpad queried, exact queue, readiness, progress, UI and tests inspected; previously studied catalog 2026-12-14-r1 and live-state guidance revisited. New exact-head checks pending, no V1 writes or deployment.

## December 15 — consolidated successor review checkpoint

The former integration candidate #573 at `6287cfbe2dddfffa7b0fba085219451cf0897a12` passed all fourteen checks. The student review #574 at `5bbd21a10965d883539c17e0968d068a9e4d73a0` passed 2,186 tests, build, four browser configurations and corrected study declaration. #575 at `d0021a076f103797d5eaccd8e14ab0ce66a8769d` passed 2,195/2,195 tests (292 files, main-quality run 49621584473, tested integration checkout `2fef791d3db28488223b2d992d48281612f23447`), all four browser configurations (49621584765), both isolated auth configurations (49621584671) and corrected study declaration/audit (49621586739). Initial study event 49621584495 captured the stale declaration; retain the failure and corrected event, do not report the first event as successful. The nine distinct latest checks are successful. Earlier palette-transition failures and runner APT failure remain documented.

Exact GitHub compare: #575 is 15 commits ahead and zero behind #573, 56 changed paths; main `f16cece297bc98f7b3768d69cad76d136195b07f` is an ancestor (240 commits ahead, zero behind). Consolidate by fast-forwarding the existing review-only integration branch (with this documentation-only checkpoint), not merging into main, rewriting history, or opening another competing candidate. All tested runtime blobs remain identical to #575; its ancestors include #574 and former #573. Keep source branches/PR history and security records. #573 is the sole active integration review; #574/#575 are provenance, not separate merge candidates. Fresh main-target quality, browser, auth, demand, relational, supply-chain and study checks are mandatory for the new exact head. Independent #482/#567 and V1 agent work remain untouched; external V1 repository read-only. No publishing or production migration.

Actual downloaded artifact 16918642406 from run 49621584765, checkout-evidence matches candidate and integration checkout above. Inspected WebGL neutral before/after eight body and six head views against baseline artifact 16916293707. All 28 neutral views and 16 expression captures across WebGL/software are present; report errors empty. For the 16 body captures, minimum occupied-alpha margin 0.086111 (8.61%); largest normalized paired edge delta 0.005 (0.50%); neutral vertical edges fixed within each backend. These are clipping/parity bounds only, not character resemblance. Ten synchronous draw-submission samples per backend: WebGL median 2.90 ms at 900px, software median 16.85 ms at 360px. Not GPU completion, real-device FPS or proof of a performance improvement. Rounded pack and smoother tail transition visible; shoes still low, head/cheek silhouette and restrained expression still stylized and substantially short of reference. No artistic acceptance. Full original reference missing and unseen construction views unapproved.

Graphify index `03dc81a53d94cd858a572f4675276cada1d4fe13` stale versus main; browser-preview-gate.yml resolved to preview smoke, auth/demand and publication neighbors; muzzle patch query unresolved. Verified exact source, ancestry, checks and artifact instead. Previously studied unchanged 37-entry catalog 2026-12-14-r1; AGENTS.md, study protocol and stewardship register reviewed again; local bun unavailable. This checkpoint changes only English review documentation. Human review, visual acceptance, production readiness, license acceptance and official academic rules remain separate gates.
