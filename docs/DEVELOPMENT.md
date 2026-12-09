# DarsChin development and quality guide

DarsChin is a Persian-first product with a demo still under development. The `main` branch is the reference for accepted work; make changes through short-lived PRs. Exhausting the GitHub Actions allowance is not permission to merge untested changes.

## Before each work session

Read the [repository agent guide](../AGENTS.md), [owner decision log](OWNER_DECISIONS_FA.md), [GitHub publication policy](GITHUB_PUBLICATION_LANGUAGE.md), and [security charter](PERMANENT_SECURITY_POLICY_FA.md). Record each new owner decision with its date, stable identifier, actual status, priority, dependencies and related PR or issue, even if implementation is deferred. A plan in chat or on an unmerged branch is not a decision recorded on `main`.

## Local setup and verification

Use Node.js 22 or newer and Bun. Bun is the package manager of record and `bun.lock` is the authoritative lockfile:

```bash
bun install --frozen-lockfile
bun run verify
bun run qa:full
```

`bun run qa:full` runs the integrated checks and API smoke test and reports failure if any step fails. See [local QA without Actions](QA_WITHOUT_ACTIONS_FA.md) for the isolated environment, the exact-SHA evidence format, and local alternatives.

**Test isolation:** Set `DARSCHYN_DATA_DIR` to a writable temporary directory before the database module loads. Generate fresh test-only JWT and root credentials. Never put real student records or production secrets into a command, CI file, log, or issue. The `verify` command uses isolated data and keys; it does not target production.

`bun run build` creates the extension ZIP and web/server bundles. Do not accidentally commit the generated ZIP. On Windows prefer `bun run verify`; `npm ci` is no longer the authoritative path because the old npm lockfile was removed.

<!-- Preserve the fragment already cited by the decision log. -->
<a id="آزمون-عملیاتی-نیازسنجی-و-نسخهٔ-ساختهشده--۵-آذر-۱۴۰۵"></a>

## Historical November 26, 2026 checkpoint: production-build demand smoke test

On the validation branch, the GitHub gate ran `bun run smoke:api` after TypeScript, Vitest and the build. It launched the real `dist/server.cjs` in production mode on a local port, with a temporary database and randomly generated keys. It did not contact the VPS or use real student data.

The added scenario exercised local CAPTCHA login; synthetic profiles for two entry cohorts; form creation by a scoped manager; draft visibility and cohort isolation; publication; conditional-question validation; submission and replacement of a response; rejection of a student requesting a management report and of a limited manager requesting a private export; a permitted root report; closure of the form; and confirmation that answers and form state survive a restart. Fixture accounts were seeded in a temporary file only while the process was stopped, without changing public registration. Test data was removed afterward.

Acceptance means the entire gate succeeded on the exact SHA. Do not claim a result before inspecting the actual run. This smoke check does not replace browser testing, real SMS delivery, multi-process database migration, or a VPS health check. Roll back by reverting the PR; this change needed no data migration.

## Pull request checklist

- [ ] Document the goal, observable behavior, scope and owner decision ID.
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

