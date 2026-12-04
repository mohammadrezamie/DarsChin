# GitHub publication language

**Owner decision, December 2, 2026.** English is the authoring language for new GitHub documentation, README text, issues, pull requests, release notes, templates, and development records. The DarsChin application, including user-facing help and existing fixtures, remains Persian-first and right-to-left. Do not translate API identifiers, commands, paths, the legal license, private material, or citations merely to satisfy the check.

This decision supersedes the [November 2026 Persian publication policy](PERSIAN_DOCUMENTATION_STANDARD_FA.md) for new GitHub text only. Historical material remains at its existing paths; an English translation can keep the original filename and date. A dated statement or test report is not rewritten into a claim about the current release.

## Validation and migration

- `bun run docs:check` checks new and translated official Markdown for readable English prose. Code fences, inline code, URLs, and comments do not count as prose.
- [The migration inventory](.legacy-publication-language.json) records remaining Persian documents from the audited main snapshot. The existing Persian prose rule still applies to every document in that inventory. This is classification, not a waiver: both tracks are checked, and missing, duplicate, or unknown entries fail the gate.
- Do not add a new document to the legacy inventory. When translating an existing document, remove its path from the inventory in the same PR and preserve its links, dates, evidence, and scope. For a small update to a legacy document, write the added development prose in English and keep the existing historical text until the whole file is reviewed.
- For old branches with Persian-only files outside the baseline, translate their active GitHub-facing prose in the integration review instead of expanding the legacy inventory. Do not translate product UI or historical source files as part of this migration.
- Keep the normal security checks, types, tests, build, and isolated API smoke gate. The language check catches missing or wrong-language prose; humans still review accuracy and policy compliance.

The initial batch covers the root readme, contribution and security entry points, PR template, and active language guidance. Use the migration inventory for the remaining backlog. The retired November policy is historical context, not a second set of contributor instructions.
