---
name: darschin-quality-gate
description: Reproducible Bun and Node verification, dependency review, exact-SHA CI, and safe integration.
---

# DarsChin quality gate

1. Preserve the current Node.js 22+ and Bun toolchain, committed bun.lock, scripts, and supported runtime. Do not replace frameworks or package managers for novelty.
2. Run focused regression checks while developing, then one coordinated full verification batch after the coherent change is complete. Use isolated synthetic data and freshly generated test secrets.
3. Verify frozen dependency installation, documentation policy, public-source checks, TypeScript, unit and integration tests, production build, API smoke, and relevant browser/security suites.
4. Every reported result must name the exact commit SHA and distinguish pass, fail, skipped, and blocked. A green run on a parent or earlier SHA is not evidence for the current candidate.
5. Review dependency provenance, license, advisories, compatibility, lockfile changes, transitive risk, and rollback before updates. Keep major upgrades separate and evidence-led.
6. Check the existing laptop/browser runner and public GitHub Actions before adding tooling. Do not install a new runner, browser package, paid service, or dependency merely to satisfy a checklist; justify and obtain the appropriate approval first. Use owner-authorized public GitHub Actions comprehensively. Do not run untrusted PR code with write credentials, weaken gates, expose secrets, or grant runners access to production.
7. Merge only after required checks and review pass on the current head; verify main again after merge. Production deployment remains separately authorized.
