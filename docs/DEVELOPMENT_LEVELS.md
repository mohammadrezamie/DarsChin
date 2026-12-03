# DarsChin development and maturity levels

These levels map desired capabilities, not completion claims. Do not remove existing functionality without a decision, tests, and a change record. Use related documentation and tests on the exact commit to establish actual status.

## Level 0: Repository health and repeatable testing

Keep a single source of truth for the website and extension, locked dependencies, an isolated test database, reliable CI, and no real credentials in fixtures. Accept only when a clean checkout passes the required checks or a reproducible failure has been recorded in an issue.

## Level 1: Academic policy engine

Prerequisites, corequisites, formally approved exceptions for failed courses, credit caps, and final-semester rules must come from administrator-configurable rules and curricula. Never infer exceptions from course names. Only use the recorded normal 12–20 credit range, a possible increase after **prior-term** GPA above 17, and the 2–24 credit final-semester range where owner-verified rules authorize them. Acceptance requires positive and negative tests and an approved source for every rule. General Islamic studies rules still await owner clarification and approval.

## Level 2: Authentication and authorization

Provide secure sessions, role-aware sign-in, server-side authorization, safe recovery and OTP flows, and no public-form privilege escalation. Require positive and negative route tests.

## Level 3: Student workspace

Provide academic records and history, reasons for eligibility, a priority queue with course-code-only copy, alternative groups, a weekly timetable, and clashes. Test the API and interface and preserve course/group identities and order when rearranging choices.

## Level 4: Administration

Support management of curricula, dependencies, offerings, academic configuration, users and access through validated, audited flows. Only authorized administrators see administrative information.

## Level 5: Public product experience

Provide a responsive landing page, clear sign-in and registration, motion that respects reduced-motion preferences, versioned extension downloads, and honest capability descriptions without fabricated metrics. Verify accessibility and different display sizes.

## Level 6: Educationalyar extension

Read available classes with search detection, pagination, batching, normalization, deduplication, and minimal domain permissions. Published builds must not hardcode `localhost`. Test with fixtures and separately with an explicitly authorized live source.

## Level 7: Synchronization and matching

Validate ownership, part order, size, structure, and stable group identity. Retries must be idempotent and failures preserve current records. Extension imports enter review rather than publishing automatically. Retain history after restart.

## Level 8: Authorized automated data intake

Support authorized sources through shared review and normalization, record source and time, report errors, and add an alternative to manual uploads only when access is lawful and reliable.

## Level 9: Security and deployment readiness

Validate the environment, rate-limit requests, log safely, test backup and restore, and plan migration, HTTPS, health checks, and rollback. Require a real rehearsal in an isolated environment, not just documentation.

## Level 10: Official API and scalability

Separate the official provider from the academic engine, provide transactional multi-user storage, and monitor performance and data freshness. Require a versioned contract, observability, and a tested migration.

## Standing scope

Maintain a Persian-first Iranian product experience, protect data, and verify academic rules at all levels. This roadmap originally called for Persian repository documentation; the [later GitHub publication policy](GITHUB_PUBLICATION_LANGUAGE.md) supersedes that part for new GitHub writing, not the application.
