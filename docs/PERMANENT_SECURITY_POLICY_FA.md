# Standing DarsChin security and secure development policy

**Standing P0 requirement for contributors, maintainers, forks and deployment operators — version 1, November 1, 2026.**

This is a technical contract for future changes, not a guarantee of security or independent audit certification. See the [incident runbook](SECURITY_INCIDENT_RUNBOOK_20261101_FA.md) and [incident tracking issue](https://github.com/mohammadrezamie/DarsChin/issues/4) for current exposure status. Read this policy before every PR. Do not weaken it without reviewing the security consequences.

## 1. Principles and scope

1. **Public source, private data.** The public MIT license covers source only. Never publish real student credentials, phone numbers, records, databases, messages, Excel exports, logs, API keys, JWTs, recovery keys, environment files, private VPS details, or other owner infrastructure details in source, tests, issues, PRs, artifacts, screenshots, caches, releases, or docs.
2. **Least privilege and default denial.** Authenticate and authorize students, delegated administrators, Root and guests independently on the server. Hiding a React button is not authorization. Owner-only API restrictions do not replace reverse-proxy controls for static pages.
3. **Isolate installations.** Forks and self-hosted instances do not get access to the maintainer's database, domains, messages, files, servers or infrastructure. DarsChin must not read or modify Tekin deployments, backups, keys, runners or environment files. Leave the current host untouched without operator authorization.
4. **Use verifiable evidence.** Tie fixes to executed tests for a particular SHA and state the limitations. Green CI does not guarantee security, deployment health or removal from Git history.

## 2. Code requirements

### Authentication, authorization and sessions

- All student and administrator endpoints must use `authenticate` and server-side role and permission checks. An ID is not authorization: verify ownership, authorized processing scope, intake, degree, major, campus and term. Test isolation between students and between Root and a delegated administrator.
- Grant `super-admin` only when the reserved ID `usr-super`, the configured Root phone number and the stored role agree. Do not derive Root from request payload, localStorage, imports, labels, or an arbitrary phone number.
- Login, recovery and OTP flows must resist account enumeration and have attempt limits, server-side CAPTCHA, valid expiry, one-time use, hashed passwords or verifiers, and session revocation after credential changes. Missing CAPTCHA or SMS must not cause production to fail open.
- Use a unique, strong `JWT_SECRET`. Do not trust tokens from another service, JWTs signed with a public key used as a shared secret, or other untrusted client input. Do not log passwords, tokens or keys.

### Data, persistence and input

- Validate schemas, sizes and counts for JSON, CSV, Excel, ZIP, queries and filenames. Defend against prototype pollution, path traversal, SSRF, unsafe code execution and ZIP bombs. Add external input to the official catalog only after review and approval.
- Stage sensitive changes and their audit records together, then persist them atomically. Restore in-memory state when the save fails. Do not send a success response or uncommitted data. Restore operations require a verified private backup, sandbox test and rollback plan.
- Do not mix synthetic and real data. `NODE_ENV=production` must not enable mock OTP or known-password demo accounts. Use least privilege for production database files outside Git. JSON storage is for single-process operation only.
- HTTP `500` responses must not expose stack traces, server paths, `err.message` or private data. Use `Cache-Control: no-store` for account, profile, transcript, support, backup, SMS and all sensitive responses. Public views and files must contain only material approved for publication.

### Frontend and extension

- Do not use `dangerouslySetInnerHTML`, `eval`, unreviewed third-party scripts, unknown URL imports, or untrusted CSS/HTML. Render Amoozeshyar content and user messages as inert data.
- Minimize extension permissions and limit `manifest`, `postMessage`, `chrome.storage` and API use to the expected origins and required data. Do not store, send or record real credentials without an approved plan and specific consent.
- PWA and service-worker caches must exclude authenticated responses, JWTs, user APIs and backups. Prevent XSS, CSRF appropriate to the bearer/cookie model, open redirects and injection.

## 3. Repository and supply chain

- Make changes via a PR on a branch derived from clean, current `main`. Do not merge old or contaminated refs into `main` without review or use a history merge for them. Squash merges also require tree review and passing CI.
- Do not commit credentials, real data, `.env` files or ZIPs produced from real runtime data. Before a PR, run `bun run repo:public-check`, scan for secrets and consult `SECURITY.md`. This checks current files and known patterns, not the entire history.
- Justify new dependencies and review authorship, license, dependency chain and known vulnerabilities. Preserve `bun.lock`. Use least privilege for GitHub Actions (default `permissions: contents: read`), prefer pinned SHAs for third-party actions, and do not give untrusted PRs access to production secrets.
- Expected GitHub settings for `main`: require PRs and checks, guard against forced pushes and deletion, require owner review of sensitive changes, and use Secret Scanning, Push Protection and Private Vulnerability Reporting where available. Documentation does not enable these settings.
- Only the account owner enables branch protection or rulesets. Report an empty ruleset API result as an open blocker, not as evidence of protection.

## 4. Required verification gates

Before merging:

- Run TypeScript, the full test suite and build with `bun run verify` on the **exact PR SHA** using an isolated synthetic database. API and security changes require negative HTTP authorization tests, role/student boundaries, private-data handling, storage errors, and 4xx/500 behavior.
- For runtime or deployment changes, run `bun run smoke:api` and stage the candidate when possible. Clearly record results; report an inaccessible environment as untested, not passing.
- After merge, check the `main` gate on the landed SHA. Production deployment requires separate authorization, backup/rollback and operator approval. This policy does not itself authorize deployment.
- For UI changes, verify mobile, RTL, keyboard, light/dark mode and onboarding. Obtain owner direction for appearance changes, roles or new menus. Do not add binding Islamic Studies rules without the owner's explanation and approval.

## 5. Reporting and incident response

1. Report vulnerabilities, secrets and affected identities privately. Public issues may contain only a sanitized description without exploit details or sensitive data. See the [private reporting policy](../SECURITY.md).
2. If a credential may have been exposed, the service owner first revokes or rotates it, resets sessions and reviews audit records. Any history scan or rewrite needs a backup plan and coordination with GitHub Support. Removing a secret from HEAD does not undo exposure.
3. Record incident date, SHA, review scope, verified tests, impact, residual risk, required operator actions and open/closed state. Do not claim complete remediation without independent evidence.
4. For a vulnerable dependency, evaluate the replacement in isolation, test integration, keep a rollback option and coordinate responsible disclosure. Do not install or update automatically on the server.

## 6. Contributor contract

Every PR must answer five questions: What does it read or write? Who is authorized? What happens on invalid input or disk failure? What can be exposed or cached? Which exact SHA qualified the tests and rollback plan? A PR without an answer is not ready to merge.

Link this policy from `AGENTS.md`, `CONTRIBUTING.md`, the PR template and `docs/INDEX.md`. Future changes must preserve or improve security. Exceptions require a risk assessment, explicit owner approval, written evidence and reviewable tests.

### Mandatory safeguards added November 1, 2026

- Login and GET /me must never grant roles. Change access only through the Root workflow with audit and a complete save.
- JWT logout must revoke the session server-side when there is no per-device session store. The documented implementation increments `sessionVersion` to invalidate existing sessions, rather than only clearing browser localStorage.
- The public curriculum API exposes active versions only. Drafts and archives require an administrator with a valid JWT and `curriculum.manage`.
- Changes to administrator identity, access scope, private surveys, SMS or course groups must roll back with their audit records when `db.save()` fails, without disclosing internal errors.
- Fail production startup on a short `JWT_SECRET`, weak or duplicate Root/recovery credentials, an invalid Root number or `MOCK_OTP_CODE`.
- Apply separate request limits to OTP verification, recovery and live ZIP downloads. In-memory limits do not replace a WAF or shared store for multiple workers.
- See the [comprehensive audit and owner actions](SECURITY_COMPREHENSIVE_AUDIT_AND_OWNER_ACTIONS_20261101_FA.md).

### Downloadable files and server errors

Public endpoints and build tools must not package the entire extension directory. Use only `extension/public-files.json`; exclude extra files, symlinks, backups, credentials and environment fixtures. Before streaming a private Root export, including an Excel export or backup, successfully persist its audit record; deny the download if auditing fails. Do not record exception text, stacks, URLs, request bodies or secrets in Express errors or logs. Keep synthetic confidential-path tests for this contract.

### Amoozeshyar synchronization and atomic staging

Extension data enters through the administrator approval queue; neither replay nor a failed save may automatically publish it as an official offering. Persist the job ID, chunk count and contents, `importBatches` and `importRecords` together, and restore the prior state on disk errors. Limit total job size, chunk counts and incomplete jobs per user. Changes to limits require abuse-resistance tests. See [atomic staging and tests](SYNC_ATOMIC_STAGING_SECURITY_20261101_FA.md).

### Academic catalog integrity and prerequisites

Administrators and migrations must not permanently delete referenced universities, campuses, tracks or courses. Check direct references and nested rule sources from curricula, student records, offerings and prerequisites. If deactivation is allowed, retain historical links. Validate data type, duplicate codes, applicable years/terms and finite credit values before saving, and roll back on `db.save()` failure. See [catalog integrity](ACADEMIC_CATALOG_INTEGRITY_20261101_FA.md).

### No direct-API bypass of scheduling and eligibility

Use one server-side validator for all selected groups when creating or updating a student plan. Reject confirmed class-time and exam start conflicts without relying on UI warnings. Do not invent a final-term exception or eligibility using a hard-coded 24-credit limit or another course or curriculum. Administrator overrides require an explicit choice within current configuration. Debug logs must not contain student history or prerequisite status. See [planner conflicts and verified eligibility](PLANNER_CONFLICTS_AND_VERIFIED_ELIGIBILITY_20261101_FA.md).

### P0: serve only reviewed public static files

The extension ZIP allowlist is not enough. For both `/extension-files` and `/mock-portal-static`, check approved names and real paths before serving files with `express.static`. Never publish extra files, backups, keys, dotfiles or intermediary symlinks. Route and allowlist changes require positive and negative HTTP tests and verification that official downloads still work. See the [static file allowlist report and tests](PUBLIC_STATIC_ALLOWLIST_SECURITY_20261101_FA.md).

### Protect group priorities and incomplete prerequisite rules

Alternative groups and course priorities, even if a primary group is absent, must belong to an active course in the student's curriculum, the correct term and the same account's campus. Reject duplicate identifiers and unbounded data. A reference to an inactive or missing course, an empty GROUP or an invalid operator does not grant eligibility. A genuinely valid OR branch still qualifies. See [priority, cohort and fail-closed rules](PRIORITY_FALLBACK_COHORT_AND_FAIL_CLOSED_RULES_20261101_FA.md).
