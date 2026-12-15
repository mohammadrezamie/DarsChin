# Successor Rust dependency qualification

Scope: independent test-only student-plan crate, Laravel Rust 0.3.0, Rust 1.100.1. No production runtime dependency or release authorization. Read-only comparison with Scheduler at 9683c706400375f9d177645ad4269b009fdf8b1c: 369 lock entries, byte-identical lock after local package name substitution, existing serde_json float_roundtrip feature enabled in successor. Same lock is not evidence that the actual feature graph or security acceptance is identical. No change to Scheduler.

## Gate

Public DarsChin isolated workflow only. Use pinned cargo-audit 0.23.0 and a freshly retrieved RustSec database, deny warnings, no ignores or waiver. Record checkout SHA, exact Cargo.lock SHA-256, scanner version, database revision and scanner output, including failure. Scanner installation is QA tooling, not a production dependency; its own dependency health must be assessed separately. Fail closed if scanner, database retrieval, metadata reconciliation or lock check fails. No private CI, credentials or live host use.

Cargo metadata --locked is reconciled with the actual lock identity and checksum inventory. Only name, version, source category, checksum and declared license are emitted, never local paths or raw metadata. Missing/unknown declarations, unexpected sources, mismatched package identities and unobserved lock entries cannot be silently ignored. Four targeted inventory tests include actual 369-entry lock verification. An incomplete inventory may indicate platform-only/inactive packages; investigate rather than removing those entries.

## Required review before release

A successful scanner only establishes its findings at that recorded database revision, not absence of all vulnerabilities. Declared SPDX expressions are not legal acceptance: inspect actual license texts, choose permitted dual-license options, preserve required notices, assess transitive build/test/runtime and platform reachability and document reviewed obligations. Review beta framework stability, scanner tooling, advisories and maintenance posture, and rerun against the exact integrated head before production. No blanket license approval or advisory exception. Node stays authoritative until end-to-end migration, authentication, backup/restore and security gates qualify.

Provenance: read-only [V1 supply-chain workflow](https://github.com/mohammadrezamie/university-course-scheduler/blob/9683c706400375f9d177645ad4269b009fdf8b1c/.github/workflows/rust-dependency-review.yml) and [V1 governance skill](https://github.com/mohammadrezamie/university-course-scheduler/blob/9683c706400375f9d177645ad4269b009fdf8b1c/.agents/skills/vahedchi-rust-dependency-governance/SKILL.md). Adapted gate, no V1 changes. Graphify 03dc81a stale against successor main 01dc234; exact lock, existing workflow and student-plan dependency boundary inspected. Exact candidate CI pending.
