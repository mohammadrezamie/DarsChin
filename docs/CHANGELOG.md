# DarsChin changelog

This record supplements Git commits and pull requests. Write new entries in English with a date, a commit or PR link, and the actual verification status. Follow the [current publication language policy](GITHUB_PUBLICATION_LANGUAGE.md); keep dated historical decisions intact.

## December 3, 2026: recent merged changes

- [#198](https://github.com/mohammadrezamie/DarsChin/pull/198): clarified the English self-hosting guide and added offline link and anchor checks for six maintained documentation pages. No VPS or credential operation was performed.
- [#197](https://github.com/mohammadrezamie/DarsChin/pull/197): made the root README and documentation entry points easier to navigate, translated the pilot guide, and verified the linked demo routes.
- [#196](https://github.com/mohammadrezamie/DarsChin/pull/196): prevented duplicate credit counts on repeated group selection and excluded inactive groups from the active term's credit limit.
- [#195](https://github.com/mohammadrezamie/DarsChin/pull/195): prevented selected-group removals that would invalidate a retained course's current requirement.
- [#194](https://github.com/mohammadrezamie/DarsChin/pull/194): grouped equivalent exam dates and corrected student calendar exports without inventing start times or durations.

These changes were merged and passed their cited PR and main checks. This section is not a release announcement or live institutional verification.

## November 1, 2026: previous Persian authoring decision

At the time, the owner designated Persian for GitHub documentation, including the README, contribution, security, deployment, and PR templates. The [previous language standard](PERSIAN_DOCUMENTATION_STANDARD_FA.md) preserves that decision. Technical identifiers, commands, and the original MIT text were not altered. The newer English GitHub policy supersedes it only for repository authoring; the product remains Persian-first. The older documentation change did not deploy new code, close remaining security actions, or introduce academic policies.

## October 24, 2026: historical integration

- Moved landing, admin sync monitoring, sign-in routing, history preservation, and section ordering to the verified development toolchain.
- Kept the Chrome extractor unchanged pending a real authorized Educationalyar sample; separated received, reconciled, and failed states.
- Improved OTP mobile normalization, data types, validation, reset test determinism, and build output.
- Ran Bun locked installation, TypeScript, tests, web/extension/server builds, and isolated Express health smoke in that environment. No production deployment or live Educationalyar acceptance was recorded.

## Earlier pre-release notes

- Read the structured `success` sign-in result and routed students and administrators separately.
- Persisted sync jobs and snapshots.
- Added agent guidance, product status, development levels, architecture, and demand design.
- Validated sync chunk bounds and sizes, identical retries, identifier conflicts, and completion.
- Designed nested extension matching with exact course code/name, verifiable capacity/time, and stable source identifiers.
- Distinguished successful and unsuccessful states in admin monitoring instead of showing only “received.” Some tests had not run when these notes were recorded.

For current evidence, see the [project status checklist](PROJECT_STATUS.md) and [documentation guide](START_HERE.md). The [historical security incident](https://github.com/mohammadrezamie/DarsChin/issues/4) remains separate.

## Unreleased — scheduler component coverage foundation
- Record the University Course Scheduler's exact-credit component model candidate in [PR #89](https://github.com/mohammadrezamie/university-course-scheduler/pull/89). This is documentation-only in DarsChin; no successor runtime, data or deployment change. The scheduler PR's documentation check passed after its evidence-ledger correction; Rust CI is still in progress. Component-level session assignment, institutional approval and workload are not yet qualified.
