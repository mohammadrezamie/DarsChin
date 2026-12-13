# DarsChin repository maintenance

DarsChin is a Persian-first Iranian product. Maintenance aims for repeatable, safe, auditable releases. A working demo is not evidence that production is ready.

## Weekly and pre-merge checklist

- [ ] Check main, open PRs, stale branches, and overlapping work.
- [ ] Review sensitive changes in `server/`, `src/domain/`, `extension/`, and local data under CODEOWNERS and the security policy.
- [ ] Run TypeScript, Vitest, and the build on the exact candidate with synthetic data. Use an isolated runner when Actions capacity is limited.
- [ ] Inspect the diff for identifying information, secrets, backups, real fixtures, and generated binaries.
- [ ] Verify that changes to academic rules, especially Islamic studies curricula, have the owner's approval.
- [ ] Review tool and `bun.lock` compatibility and dependency risk. Do not force updates or update without testing.
- [ ] Update the README, technical documents, owner decision log, and change history when relevant.
- [ ] Follow the [current GitHub publication language policy](GITHUB_PUBLICATION_LANGUAGE.md). The [former Persian documentation standard](PERSIAN_DOCUMENTATION_STANDARD_FA.md) remains a historical record. The product stays Persian-first.

## Release gate

Follow the [deployment and rollback guide](DEPLOYMENT.md): verify the exact SHA, Express API and frontend independently, restart behavior, isolated backup and restore, and a rollback plan. Do not change the existing VPS connection without authorization.

## Risks and technical debt

- [Issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4) tracks possible data and credentials in old Git history, pull request refs and cached copies, and separate credential rotation.
- [Historical PR #1](https://github.com/mohammadrezamie/DarsChin/pull/1) covered early UX and sync changes. A live Educationalyar source still needs verification independent of sample data.
- [PR #8](https://github.com/mohammadrezamie/DarsChin/pull/8) records a historical fix for confidentiality of administrative exports.
- Remove duplicate-looking or generated files only after tracing build, publication, and dependency references. The [November public-source audit](PUBLIC_REPOSITORY_READINESS_20261101_FA.md#keep-the-evidence-scoped) distinguishes current-tree checks from historical cleanup.

## GitHub settings and artifacts

- Version CODEOWNERS and the PR template. Apply the current GitHub publication language policy to the template.
- Branch protection was incomplete in the October 24 review. Verify present settings rather than trusting that report.
- The intended ruleset prevents direct or destructive force-pushes and requires a real test gate before merging. Do not interpret that requirement as evidence of current enforcement.
- Keep deploy keys and confidential environment variables in the service's official secret store.
- The September 2026 Graphify index was for `61837f9`; verify freshness before using it again.

## Current stewardship

See the [repository ownership map](maintenance/REPOSITORY_MAP.md), [root-file audit](maintenance/ROOT_FILE_AUDIT.md), [active work register](maintenance/WORK_REGISTER.md), and [mandatory study protocol](design/AGENT_STUDY_PROTOCOL.md).

See [repository ownership map](maintenance/REPOSITORY_MAP.md), [active work register](maintenance/WORK_REGISTER.md), and [mandatory study protocol](design/AGENT_STUDY_PROTOCOL.md). Consolidate overlapping work after inspecting actual diffs, and archive history without breaking links. Do not close an issue merely because a draft exists.
