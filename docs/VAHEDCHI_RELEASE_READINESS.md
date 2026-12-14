# VAHEDCHI initial-release readiness and infrastructure gate

Owner requests continued development, infrastructure completion and a progress estimate for initial launch (December 13, 2026). Scope: the existing v1.0 release tracker #150 and approved pilot, not all planned future features. This is an engineering estimate, not a count of formally closed acceptance checks or a release authorization.

| Area | Weight | Estimated completion |
| --- | ---: | ---: |
| Student capabilities | 20 | 85 |
| Administration and demand | 15 | 75 |
| Academic rules and scheduling | 15 | 70 |
| UX and rebrand | 10 | 75 |
| CI and test infrastructure | 10 | 90 |
| Persistence and recovery | 10 | 60 |
| Security and live identity acceptance | 10 | 45 |
| Deployment and operational launch | 10 | 40 |

Weighted estimate 69.75 percent, rounded to 70. This is a subjective milestone estimate with uncertain scores; do not treat it as release readiness certification. The open release tracker and its P0 dependencies override this score. Current main 39b5f64e62abe9b392572ed41be5ffcc047b0a7c. Rebrand baseline 8f0b1da9984e01026a9682d951b3e25dbeb0c3a9 is draft; at assessment quality, authentication and multi-user gates passed, preview browser still running. Previous 4a2aff7 passed all four. Graphify index d6e34d3fdde79d3d81d838c43605e8f4bc86c3e4 is stale; deploy-target-gate search and impact inspected, exact gate and regression tests read.

## Infrastructure implementation

The loopback health gate now rejects overlapping paths within each target, disallows redirects (including off-host redirects), disables cache reuse by request header and demands exact JSON MIME and string release fingerprints. Existing staging-first production verification remains. This checks configured lexical path separation, not the live filesystem or symlink ownership. No writes or deploy actions.

The new offline release evidence inventory has three stages: staging prerequisites, pre-promotion acceptance, and post-deployment announcement. It validates exact SHA, expected environment, known unique check IDs, canonical timestamps, missing, failed and stale records. The 1/7/30-day freshness windows are conservative proposed operating defaults, not user-approved SLOs. Template starts entirely pending; no evidence or approvals are fabricated. No free text or private evidence paths in rows. Keep the actual evidence and inventory outside Git. A complete inventory is only a declaration; the checker cannot authenticate the records or authorize promotion. Independently inspect CI, operational evidence and owner authorization. It is an opt-in manual checker, not a mandatory GitHub ruleset or CI deployment workflow.

Run locally in an authorized environment, with SHA set to the selected candidate:

```bash
node scripts/release-evidence-gate.cjs --template --sha "$SHA" > /private/release-evidence.json
node scripts/release-evidence-gate.cjs --sha "$SHA" --phase staging --file /private/release-evidence.json
node scripts/release-evidence-gate.cjs --sha "$SHA" --phase promotion --file /private/release-evidence.json
node scripts/release-evidence-gate.cjs --sha "$SHA" --phase announcement --file /private/release-evidence.json
```

Populate each status only after independent evidence review, using canonical UTC timestamp (ISO with milliseconds). Exit 0 means the required declarations are present and fresh, 1 incomplete, 2 invalid input. None means deployed. Node built-in modules only; no secrets, remote service, dependency or paid tool. Tests cover malformed/duplicate/stale/failed/missing claims, staging versus production, bounded files and stricter HTTP gate. Exact-head new CI remains pending.

## Hard blockers and priority

1. #4 owner security remediation and historical exposure verification, branch protection, exact candidate integration (#151).
2. #16/#40 independent persistent staging, shared-host isolation, health, backup and rollback, then explicit operator-approved promotion. No current VPS access or installation proof.
3. #157/#431 durability and transactional migration: research and adapters are not a live PostgreSQL installation. Restore and workload acceptance before migration, no automatic dual-write.
4. #155/#484 real CAPTCHA/OTP/SMS and account isolation on authorized staging.
5. #141/#152/#159 verified official curricula, rules, import and manual registration boundary; #153/#154/#287 student and scoped manager acceptance.
6. #158 pilot load and monitoring, #156 real-device visual review, #505/#506 brand and legal/repository migration, domain registration and HTTPS; #160 explicit RC/pilot acceptance and tag. Vercel quota previously blocked the current preview; it is not the backend.

No main merge, server action, domain purchase, automatic deployment, license change, or release tag.

Verification update: exact workspace candidate 8f0b1da9984e01026a9682d951b3e25dbeb0c3a9 passed quality, authentication and multi-user gates. Browser preview run 49040671702 passed Firefox desktop and WebKit mobile; Chromium desktop and mobile failed an immediate assertion of admin demand shortcut aria-pressed after the hash changed (jobs 150846045199 and 150846045046). Likely async render timing, not yet proven. The urgent gate correction retains the hash and pressed assertions, waits for committed selected controls, and adds a real admin demand heading check. The new exact head must pass; no failure waived or production readiness inferred.

## Public-origin qualification — December 13, 2026

Port the useful operator diagnostic concept from #482 without importing its older UI or preview architecture. Run only on an explicitly authorized HTTPS origin, with the expected full deployed SHA, CAPTCHA mode and registration OTP policy:

```bash
node scripts/check-public-release.mjs --origin https://APPROVED-HOST --sha "$SHA" --mode local --registration-otp required
```

This default checks health fingerprint, actual JSON 404 and public challenge configuration without issuing a challenge or sending credentials. It rejects redirects, wrong MIME, missing no-store, oversized/invalid JSON, wrong SHA, unexpected config fields, test provider keys and incorrect OTP policy. On an authorized isolated staging origin, append `--issue-local-challenge` to request exactly one normal expiring login challenge; that GET does persist a challenge and count toward rate limits. It never submits an answer, logs in, sends an SMS or emits a challenge, key or response body. Turnstile mode checks configuration only. No fallback to a different mode. An owner-only installation may intentionally deny the fallback probe; this is a multiuser pilot public-origin diagnostic, not authorization to change access mode. No live call is made by CI. The tool does not qualify human verification, OTP/SMS delivery, proxy rate limiting, staging data durability, or a production launch. Keep those separate release evidence records pending until independently confirmed.

Health and API fallback now explicitly return no-store. Nine synthetic regression cases cover the diagnostic and its failure boundaries, including the optional challenge and policy mismatch. Graphify 13280a3a matches current main; rank_files identified deploy-target gate, server challenge route and existing tests; exact candidate source and prior #482 diagnostic inspected. No dependency, data migration, authorization change, deployment, or real provider call. New exact-head checks required.

## Direct-systemd release stability and template reconciliation — December 13, 2026

The production service and Nginx examples previously used 3000, but the canonical target and staging-first gate expect production 3001 and staging 3002. Align direct-systemd examples, explicit persistent directory, bounded restart burst and startup path checks. Keep Docker's independent container and host mapping unchanged. The optional `--check --systemd --samples 5` gate samples only the two canonical units using fixed read-only systemctl properties. It requires the expected account, working directory and loaded/active/running state, then checks that PID, invocation and restart count remain unchanged throughout the same-SHA HTTP observation; a failure stops before promotion verification. This is short observation evidence, not listener ownership, a backup/restore test or proof of historical restart-free operation. No service is restarted, no actual VPS inspected, no environment values queried. Graphify 13280a3a matched main; deploy-target and persistence/backup paths inspected. Parent a34d2fb quality passed 1,915 tests; desktop auth runner failed installing browser dependencies due to a Microsoft APT repository HTTP 403, and only the failed jobs were re-requested. Keep that failure and all active gates visible. New candidate requires own verification. Rollback by reverting the source commit; do not change installed units or proxy without explicit approval.

## Exact PR CI observation and complete release inventory — December 13, 2026

The release inventory now explicitly requires all six CI gates, plus distinct live SMS delivery, HTTPS public-origin, direct-systemd stability and real-device visual review declarations. Existing version-1 inventories can be read but missing new rows block the relevant phase; create a fresh template and transfer only independently reviewed evidence for the same SHA. This does not change repository rulesets or authorize a deployment.

Use the new operator-only public GitHub diagnostic with the reviewed PR number, exact head and exact main base:

```bash
bun run release:ci --pr 506 --head "$HEAD_SHA" --base "$BASE_SHA"
```

The tool checks the open same-repository PR before and after the observation, queries public pull_request workflow runs for that exact head, matches the six canonical workflow paths and PR head/base, and chooses the newest run for each. Missing, stale, pending, skipped, canceled, failed, malformed, truncated or wrong-base evidence is never treated as green. Public GET only; no GitHub token, no arbitrary URL, no credentials, no deploy. Output is a bounded sanitized snapshot; exit 0 means six run-level observations passed, 1 incomplete, 2 invalid/unavailable. GitHub public API limits can block the check; do not bypass the limits or fabricate evidence. It does not inspect individual job logs, prove the merge-ref tree, authenticate study declarations, verify review/rulesets or grant authorization. A concurrent change can occur after the final GET; recheck immediately before the normal human-reviewed integration. New operational rows remain pending until independently confirmed; the CI tool never modifies the inventory. Freshness follows the existing proposed seven-day CI window. For the direct-systemd target, systemd stability is separate from an HTTP-only green probe. If another deployment architecture is selected, revise its acceptance contract explicitly rather than marking this check passed without evidence.

Graphify main 13280a3a matched current base; workflow graph and exact six workflow sources, API run metadata and release inventory inspected. Parent eedf660 quality passed 1,932/1,932 tests in 260 files; authentication and study passed, other gates still running at initial observation. Eight synthetic CI cases and one inventory regression added; new exact-head verification required. No real deployment, new dependency or change to approved identity.

## Bounded concurrent API acceptance — December 13, 2026

The production-bundle smoke now runs a sequential baseline and an eight-worker burst, each 32 requests (four rounds of eight fixed cases). The disposable fixture checks health SHA, two separate student plan owners/terms, own demand response, other-cohort exclusion, scoped aggregate, denied student report and denied guest access. Every response is asserted; SHA-256 of the fixture must remain byte-identical across the read-only phases. The bounded helper records per-case and overall nearest-rank p50/p95/p99/max latency, elapsed time and assertion failures, without printing routes, bodies, credentials or exception messages. It drains scheduled requests on failure. No operator URL, no production traffic, no new dependencies. This is a small synthetic concurrency regression, not a sustained load test, write-contention benchmark, resource measurement, SLO or production capacity claim. p99 is effectively the maximum at this sample size. Staging acceptance still requires approved workload, CPU/memory, write durability, load/monitoring and independent authorization under #158. Four synthetic helper tests added. Also correct the previous exact-head quality failure (TS8010 in the .mjs fixture) by removing TypeScript-only annotations; no test assertions weakened. Graphify 13280a3a matched main; exact smoke, student plan and demand routes and persistence boundaries inspected, baseline quality/security skills reread. New exact-head CI required.

## Guarded student writes under concurrent API requests — December 13, 2026

Verified parent `252b31c611d90a0eadbcdafde36302f349a88256`: all six gates successful; quality run 49145061925, 1,945/1,945 tests in 262 files, typecheck, build and actual disposable API smoke. Both 32-request read probes passed with zero assertion failures and unchanged database bytes. Observed sequential p50/p95/p99 0.81/1.25/1.38 ms and eight-worker 3.11/11.15/13.50 ms; one hosted runner, synthetic loopback, not a capacity claim.

The next smoke extends the real bundled API with six concurrent same-account guarded writes to the journey field, all based on the same initial plan version, alongside an independent peer write. Exactly one winner and five HTTP 412 conflicts are required, plus the peer's independent commit. Check both plans and receipts in the persisted fixture and via authenticated endpoints; denied writes have no receipt, peer observations are isolated, exact and changed replays return distinct 409 codes and do not alter file bytes. Recheck both snapshots and replay refusal after the existing process restart. Two HTTP regressions also cover concurrent guarded writes and simultaneous identical operation IDs. No academic rule or product API contract is altered; legacy unguarded callers are still compatible and are not covered by this optimistic-concurrency guarantee. One process and JSON storage only, not a PostgreSQL rollout, multi-worker or production load test. Graphify 13280a3a matched main; exact student routes, repository, schema and tests inspected; baseline quality/security skills and study protocol reread. Exact new head remains subject to all gates and human review. No VPS, real data or provider calls.

## Production drain and restart contract — December 13, 2026

Parent 709cb35 quality run 49157576901 passed 1,947/1,947 tests in 262 files; the real bundled smoke confirmed exactly one guarded write winner, five stale conflicts, the independent peer commit and receipt/replay persistence across restart. At initial review authentication and study passed, other gates still running.

The new production lifecycle owns the periodic dispatcher and stops admission synchronously when SIGTERM/SIGINT arrives. No new periodic work is admitted after stopping; existing work and HTTP listener drain are bounded by 15 seconds (systemd examples allow 20). Nonzero exit on deadline/failure, natural exit on success; HTTP requests still reaching middleware during drain get no-store 503 and connection close. The existing interrupted-claim safety rule remains; do not retry an uncertain provider send. The smoke now checks the actual spawned process exit status on non-Windows, waits for actual exit before restart or cleanup even when forcibly killed, and verifies the expected health fingerprint before accepting a listener. Six focused synthetic lifecycle tests exercise overlap, stop, task failure, drain, timeout, and listener failure. No live SMS/provider, VPS, real data, deployment or new dependency. Limitations: no claim to drain disconnected asynchronous HTTP handlers, guarantee power-loss recovery, or qualify actual systemd behavior; the external process manager enforces the final stop timeout. Graphify 13280a3a matched main; exact entrypoint, SMS queue, smoke, service examples and baseline quality/security skills inspected. Exact new head required; rollback by reviewed source commit only.

## Shutdown verification and SMS report qualification — December 13, 2026

Parent 71d01a2 passed all six independent gates, quality 49158020066 with 1,953/1,953 tests in 263 files; three bundled disposable process exits were confirmed zero after SIGTERM. This is not VPS evidence. The next candidate unifies provider delivery-report admission, expiry, response validity and bounded direct-send metadata parsing; see [SMS port](ROOT_PROVISION_AND_SMS_PORT.md). No actual SMS or operational acceptance. Fresh CI required.

## Provider transport qualification — December 13, 2026

Parent 66b1311 passed all six independent gates: quality 49158688616, 1,961/1,961 tests in 264 files and bundled API smoke. New candidate removes the unbounded production SDK report read path, preserving its documented wire contract and adding a mock parity test plus bounded shared send/report transport. See [SMS port](ROOT_PROVISION_AND_SMS_PORT.md). Live provider acceptance, real credentials and staging remain open; no actual send or report lookup.

## Initial release progress checkpoint — December 14, 2026

Measured baseline: f1a09517778e2abba8e20a542309efa6ff0a972f, main 13280a3a8305c80749040b989dd471308da30f72, 145 commits ahead and zero behind. Full non-truncated Git tree comparison: 297 added and 137 modified blobs, zero removed (434 paths); the compare endpoint returns only 300 files, so do not sum its truncated line counts as a total. Quality 49166059867 passed 2,009 tests in 269 files, typecheck/build/API smoke on merge SHA fbc9b1b9c7a529f83ee844b7585330593f5ea0e4. At measurement, five gates passed and research 49166059834 was running. Last fully verified prior head 34585a3 passed six gates and 2,003 tests. Graphify 13280a3 matched main (2,864 nodes, 7,716 edges, 159 communities), not the redesign head.

Updated subjective engineering estimate, using the original weights and v1 pilot scope (not measured completion or authorization): student 88, administration/demand 85, academic rules/scheduling 78, UX/rebrand 75, CI 95, persistence/recovery 75, security/live identity 55, deployment 45. Weighted result 76.55%, approximately 77%, compared with the earlier 70% estimate. Evidence includes student discovery, manual queue, scoped demand, five-sheet aggregate workbook, saved identity protection, bounded provider transport and real bundled restart/receipt smoke. UX remains unchanged in this estimate without real-device review; CI green is not live operational acceptance. Key remaining gates: exact-head human review/branch protection, verified academic charts, historical security owner actions, real CAPTCHA and SMS, staging isolation/restore/load/monitoring, domain/HTTPS and visual/pilot acceptance. No claim of production readiness or real service verification.

Successor shares offering identity/reference checks between the live server and local synthetic demo, preserves unavailable saved selections for explicit student removal and rejects coercive input. Existing regression that expected silent removal is replaced with explicit refusal/deactivation/removal checks; no gate removed. Demo has no server authorization or durability evidence. Five additional focused tests; exact-head CI required. No merge, VPS or real student changes.

## Exact-SHA filesystem metadata and bounded loopback verification — December 14, 2026

For the canonical direct-systemd deployment, an authorized operator can add `--filesystem` to `--check --systemd --samples 5`. This read-only option checks metadata of each configured release root, data directory, environment file and current symlink, requires an exact SHA directory and a direct current link to it, rejects symlink ancestors, hard-linked environment files and equal filesystem identities, and repeats observations during HTTP sampling. Production checks staging first, refuses cross-target inode aliases and rechecks staging metadata at the end. No environment file or database contents are opened, no real data is logged, and no service or path is modified. It does not prove nested mount isolation, permissions of every file, socket ownership, release artifact integrity, backup restore, or absence of changes between observations. Only the canonical direct-systemd layout is covered; no change to Docker semantics. The HTTP probe now requires no-store, bounded valid UTF-8 JSON (64 KiB), matching health SHA and a proper JSON failure envelope; errors do not print response bodies or transport details. No live host was inspected. Keep independent staging isolation and other operational evidence pending until authorized operator verification.

## Required CI job and independent operational evidence — December 14, 2026

The operator-only `release:ci` diagnostic now reads the six exact-PR workflow runs and the 12 required jobs (quality, two authentication, two demand, four browser preview, one relational research and two study). It checks the required substantive steps against the reviewed workflow names; missing, skipped, failed, malformed, stale, wrong-revision, duplicate or unexpected jobs cannot produce `ciEvidencePassed: true`. It uses the public latest-jobs filter; a retained successful earlier job attempt is accepted only for the same run and exact PR head, and missing earlier jobs fail closed. It rechecks the run list and PR after job observation so a newly observed rerun or changed revision requires a new inspection. `allRequiredRunsPassed` describes run metadata only; CLI exit 0 now also requires `allRequiredJobsPassed`. The fixed-origin GET diagnostic reads no credentials, does not fetch artifacts or job logs, and does not attest the tested merge tree, artifact contents, branch protection, review or deployment. GitHub PR association metadata may reflect current refs; independently compare the actual checkout/merge SHA and reviewed tree before integration. A change after final observation remains possible. Rate limits or unavailable endpoints fail closed; no bypass.

The local declaration inventory additionally requires separate `exact-integration-review`, `staging-filesystem-layout`, `production-systemd-stability`, `production-filesystem-layout` and `production-public-origin` evidence. These are conservative proposed operating requirements for the existing direct-systemd contract, not live verification. Regenerate the template and transfer only independently reviewed same-SHA entries; missing rows block the appropriate phase. Staging evidence cannot qualify production; CI does not fill the inventory automatically. No release authorization or live checks are granted by the diagnostic. No dependencies or workflows changed.
