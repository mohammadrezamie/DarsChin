# DarsChin development contract for contributors and AI agents

> Before planning or changing code, read this contract, the [agent instructions](../AGENTS.md), the [owner decision log](OWNER_DECISIONS_FA.md), the [historical Persian documentation standard](PERSIAN_DOCUMENTATION_STANDARD_FA.md), and the [standing security policy](PERMANENT_SECURITY_POLICY_FA.md). The latest explicit owner decision takes precedence over historical instructions and must be recorded in GitHub.

## 0. Keep a permanent record of owner decisions

Since October 25, 2026, every development instruction, bug report, idea, plan, priority change, constraint, open question, or replacement decision must be recorded in the repository, even if it has not been implemented.

1. Add a dated entry to `OWNER_DECISIONS_FA.md` with a stable ID, scope, priority, implementation and test status, and related PRs or issues.
2. Update the relevant product, architecture, security, or testing document. List new documents in `INDEX.md`. Link superseded decisions to their replacements rather than deleting them.
3. Distinguish work on a branch, a PR, a merge to `main`, completed tests, and deployment.
4. Never commit real student information, private phone numbers or credentials, private outputs, or secrets for documentation purposes.
5. Do not treat chat memory or an unmerged branch as proof of what the governing files and current GitHub state say.

**Language decision:** The November 1, 2026 instruction to write official repository materials in Persian (except technical commands and the legal text of `LICENSE`) was superseded on December 2 by the [English GitHub publication policy](GITHUB_PUBLICATION_LANGUAGE.md). The product stays Persian-first and RTL; the license text is unchanged.

**Historical priority, October 25:** A verified demand survey for the Science and Research Branch electrical engineering department, covering multiple intake cohorts, confidential individual reports, and separately identified self-reported graduation status. The two-to-three-week estimate was a planning target, not a promise of deployment or acceptance.

## 1. Product mission and boundaries

DarsChin helps Islamic Azad University students understand course eligibility, build a timetable, compare and prioritize sections, find conflicts, and prepare for official registration. Authorized administrators manage curricula, course conditions, and actual student demand.

The web app is the product. The Chrome extension is one path for importing data from the university system; the historical extension contract below concerns Amoozeshyar. A demand response is not official registration. A positive planner result is neither university authorization nor a promise that a course will run.

The default experience must be clear, simple, mobile-first, and RTL in standard Persian. Keep any previously approved additional languages and use LTR layout for English navigation.

## 2. Development authority and approval boundaries

**OWN-DESIGN-AUTONOMY-20261212 — Binding, repository-wide, December 12, 2026.** The owner delegates the entire visual design, UI/UX, usability and frontend architecture to the development team and its agents. No prescribed visual style, palette, typography, component appearance, layout, motion language or frontend framework is binding. Liquid Glass and Apple-inspired styling are optional references, not requirements. Full redesign or frontend replacement is allowed when justified by evidence, with no arbitrary deadline. Optimize for distinctive, world-class quality, real task success, accessibility, speed, maintainability and security, not novelty for its own sake. This supersedes conflicting historical visual requirements, including OWN-LIQUID-GLASS-20261206. Preserve the academic companion mission, Persian-first RTL, pilot scope, access controls, saved data, academic rules, license obligations, Graphify, exact-head verification and separate deployment authorization. See the [design autonomy charter](DESIGN_AUTONOMY_20261212.md).

Design choices need no per-decision owner approval; product safety and release verification remain unchanged.

The owner authorizes coherent technical, security, accessibility, UX, testing, and architecture work. Do not change academic regulations, prerequisite or corequisite semantics, failure exceptions, final-term rules, minimum credits, GPA thresholds, track selection, or special course exemptions without approval.

For an ambiguous academic rule, preserve the current valid behavior without expanding it. Record the curriculum identifier, impact, and official source. Obtain the owner's explicit approval before changing the meaning and continue independent work in the meantime. Preventing a bypass or rejecting invalid data does not authorize inventing a rule.

### Curriculum-specific course conditions

Under [OWN-022 and OWN-023](OWNER_DECISIONS_FA.md), minimum completed credits for projects or internships and any special condition must be administrator-editable and scoped to the university, campus, degree, major, intake cohort, and curriculum version. Do not hard-code universal values. A course may have zero or more prerequisites and corequisites, a minimum-credit requirement, and AND/OR combinations. Do not populate actual curricula automatically without approved data.

Before asking how to interpret a regulation, check the [academic regulation research](ACADEMIC_REGULATION_RESEARCH_FA.md) for the official source, date, version, and applicable cohorts. Mark claims as requiring confirmation if the source cannot be validated.

Do not add binding Islamic Studies rules until the owner explains and approves the Islamic Azad University curriculum for continuous non-medical bachelor's degrees, its exceptions, and how to structure it.

## 3. Academic behavior must come from valid decisions

- A prerequisite normally must already be passed. Mathematics 2 after Mathematics 1 illustrates a prerequisite, not a corequisite.
- A true corequisite may be taken in the same term as the target course or may already have been passed.
- A failure exception applies only within an approved, applicable rule. If concurrent enrollment is required, both courses must be in the student's same-term set.
- If the required course has not been passed and is not in the permitted same-term set, block the dependent course and explain why.
- Eligibility depends on the single active curriculum, university, campus, degree, major, intake cohort, actual selected track, and individual record.
- A passed course is normally ineligible for selection again unless an explicit approved exception applies.
- Historical regulations mention 12 to 20 credits in a regular term, a possible upper limit of 24 with a **prior-term** GPA above 17, and 2 to 24 credits in the final term. Use these figures only in approved configurations and applicable scopes. Cumulative GPA is not a substitute for prior-term GPA.
- Excluding a course from the credit cap requires the explicit `isExtraUnit` flag and an approved administrator decision. Do not infer an exception from a Persian course name.
- Keep academic rules in one domain engine rather than maintaining inconsistent versions in the frontend, surveys, and extension.

If the implementation contradicts a documented binding rule, first add a regression test or document the discrepancy. Fix it without adding a new interpretation.

## 4. Product areas

### Student workspace

Maintain profiles and academic history; explain which sections are available or blocked; provide a compact priority queue that copies only the code for the intended course; distinguish primary and fallback sections; show a continuous weekly timetable; detect class and exam conflicts to the minute; recalculate after academic history or section changes; and offer a guided, mobile-friendly experience.

### Demand surveys

An authorized administrator can publish a term's form to one, multiple, or all permitted intake cohorts. Each student sees only content applicable to their own curriculum. Validate the entire submission on the server under existing rules, including concurrent prerequisites across the full selected set. Each person has one current response per form; editing replaces the previous current response. Preserve history and aggregate reporting; permit identifiable reports only with explicit authorization and do not expose personal data to an out-of-scope administrator.

Demand responses are neither official registration nor a commitment to offer courses.

### Administration

Manage courses, curricula, cohorts, tracks, prerequisites, sections, users, roles, and permitted configuration. Validate on the server, apply least privilege and auditing, and do not show administrator tools to students.

### Import and synchronization

Keep input gateways independent and validate source, owner, term, structure, and section order. Normalize, deduplicate, replay safely, preserve history, and do not deactivate active records after a failed import. Route extension imports only to the administrator review queue. Do not guess the live Amoozeshyar DOM, or describe integration changes as verified without live testing, while an authentic DOM sample is unavailable.

## 5. Architecture

Use React/Vite for UI, Express for API and authorization, and an independent eligibility, conflict and recommendation engine, with separate input gateways, validation/reconciliation, and storage of user, data and audit records. Do not duplicate domain rules in the UI or extension. Do not remove capabilities without a documented decision and tests. See [architecture](ARCHITECTURE.md).

## 6. Security and privacy requirements

- Do not expose credentials, tokens, hashes, recovery keys, student information, or production secrets in Git, public pages, API responses, or logs.
- Check authorization and record ownership on the server for every protected route. Client-supplied data must not grant horizontal access or elevate privileges.
- Bound and validate identifiers, request size/count, imported files, and snapshots.
- Storage, audit, and authentication failures must fail safely and remain recoverable. Do not leak internal details in public responses.
- Keep demo accounts and production seeds separate; incomplete production configuration must fail closed.
- The public repository does not grant access to the owner's server or real data.
- The [owner security checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md) stays open until actual verification.

## Mandatory batch cadence (December 10, 2026)

Follow OWN-BATCH-DEVELOPMENT-20261210 in the [owner decision log](OWNER_DECISIONS_FA.md#own-batch-development-20261210-cohesive-development-batches) and the [development guide](DEVELOPMENT.md#cohesive-development-batches). For every normal continuation, select a substantial coherent milestone and complete related implementation, integration, regression tests and documentation before publishing the candidate for the comprehensive quality cycle. Avoid micro-PRs and full CI after each trivial edit; use necessary targeted checks during implementation, then run the relevant full gates in parallel. Group related corrections before retesting. Record justified exceptions for urgent security, data integrity, release-blocking defects or CI repair. Do not inflate scope artificially or compromise reviewability, security, academic approvals, exact-head tests or deployment boundaries.

**OWN-CONTINUATION-TRANSFORMATION-20261213 — binding owner clarification, December 13, 2026.** A normal continuation request (including a short request to continue) delegates sustained, autonomous progress toward the known product objective, not permission to stop after the first small change and report it as the whole cycle. Re-read the canonical roadmap, current owner decisions, GitHub state and Graphify evidence; choose the highest-value coherent milestone and carry its related implementation, integration, tests, documentation and review as far as the current session safely permits. Keep working across independent unblocked tasks when a dependency or CI gate is running, without canceling useful checks or colliding with other agents. Use staged changes when necessary and consolidate them into a reviewable candidate. Report completed product outcomes, exact verified evidence, actual limitations and next unresolved milestone, not activity or arbitrary line counts. Record every new substantive owner instruction in the canonical English ledger; routine repetitions of the same continuation command reference this rule rather than creating duplicate entries. No arbitrary elapsed-time requirement, background-work promise, invented evidence, unsafe expansion, bypassed human review, production deployment, or academic-policy change. This strengthens OWN-BATCH-DEVELOPMENT-20261210; all security, Graphify, study, identity, authorization and exact-head verification requirements remain binding.

## 7. Required change workflow

Apply this workflow to a coherent batch, not each minor edit.

1. Check the current `main` SHA, open PRs, issue state, code, tests, and related documents.
2. Distinguish observations from assumptions and historical reports.
3. Design a coherent, measurable change and identify where academic approval is required.
4. Use a short-lived independent branch; do not work directly on `main`.
5. Run targeted tests, then `bun run verify`, and `smoke:api` for relevant changes.
6. Review the diff for private data, regressions, accidental files, removed behavior, and mobile/desktop behavior.
7. Write PRs and their descriptions in English. Report actual results for the tested SHA, limitations, and changed files.
8. Merge after green gates and owner authorization; verify `main` again with CI or appropriate tests. Do not claim unobserved success or deployment.

## 8. Required testing

Cover authentication, roles and sessions, cross-user access denials, positive/negative prerequisites and corequisites, approved exceptions, whole-course-set evaluation, curriculum/track/intake scope, credit caps, minute-level class and exam conflicts, group identifiers, import identity, snapshot ordering and duplicates, disk failures and restarts, demand-report confidentiality, builds, and the extension.

Sample data does not prove that live Amoozeshyar is compatible. Isolate synthetic credentials and databases from real ones.

## 9. Repository and release discipline

`main` is the accepted source. Do not upgrade dependencies without a justified need, compatibility review, and testing. Do not remove similar-looking files, data, migrations, or ZIP outputs without tracing their origin. Report implementation, testing, preview, and production separately. Green checks or HTTP 200 do not establish end-to-end health. Preserve Persian product usability and accessibility in Iran while using English for GitHub publication.

## 10. Historical priorities and current work

Earlier reports prioritized fixing role-based login, stabilizing synchronization history, hardening OTP, developing demand surveys, reviewing the extension and UI, then addressing deployment and security. Later PRs completed portions of that list. Check the latest PRs, CI, and owner decisions before assuming historical untested status is still current.

Prioritize active security risk, correct course selection, the path to graduation, a usable demand survey, the Iranian mobile experience, data reliability, and real tests.

## 11. Definition of done

Record the change scope, whether academic rules changed and were approved, server authorization, positive and negative tests, security/privacy review, actual test results, English documentation, PR/commit references, remaining risks, and deployment status.

Continue technical work by priority; do not substitute planning or documentation for visible progress. When an academic decision requires approval, separate that question and continue independent safe work.


## Mandatory agent study and design authority

Before implementation, follow the [mandatory study protocol](design/AGENT_STUDY_PROTOCOL.md), read the [local skill toolkit](design/AGENT_SKILLS_TOOLKIT.md), and apply the relevant skills. The [design autonomy charter](DESIGN_AUTONOMY_20261212.md) supersedes historical fixed visual preferences; the approved VAHEDCHI name, logo and VACHI character remain locked. Record exact skill paths, concrete lessons, Graphify evidence and exact-head QA in each PR.
