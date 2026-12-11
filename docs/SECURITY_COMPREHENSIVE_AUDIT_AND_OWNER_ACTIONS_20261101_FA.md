# Historical security audit and owner actions — November 1, 2026

This report does not replace independent security testing and does not establish that the project is fully secure. Record a code fix as complete only after CI passes on the exact SHA and the fix is merged. Reviewing real credentials and removing sensitive material from old GitHub history require the owner and GitHub Support. Never put confidential values in public GitHub content.

## Audit scope and changes in this batch

| Area | Historical finding | Change or gate |
| --- | --- | --- |
| Login | Login state could change before a durable audit write, and login or /me could grant Root automatically. | Save login audit with rollback and remove role grants from login and GET. |
| Sessions | The old logout reported success without server-side token revocation. | Durably increment `sessionVersion`, revoke all previous tokens and persist audit atomically. Save failure returns 503, not apparent success. |
| Curriculum publication | The public API returned drafts or archived records. | Show only `active` versions to guests and students. Administrator drafts require a valid JWT and `curriculum.manage`. |
| Demand surveys | Private survey and response changes could remain in memory after a failed save. | Roll back the survey, response, student number, status and audit together; return a generic error. |
| Identifiable survey exports | Audit was not persisted before export. | Record audit durably before returning CSV/JSON; deny export on audit failure. |
| Course offerings | Storage failure could leave incorrect create, edit or removal state in the planner. | Roll back creation, edits and removals, preserving order. |
| SMS settings | Changes and their audit could appear in memory without committing. | Restore settings and audit on storage failure. |
| User management | A failed save could leave interim changes to administrator creation, role, password, session version, activation or private-data scope. | Roll back the user and audit together, return a generic 503, and test creation, edits, deactivation and scope. |
| Production startup | Weak, example or reused credentials and mock OTP could let insecure configurations run. | Before `db.init`, require a JWT secret of at least 32 bytes, distinct Root and recovery credentials of at least 16 characters, a valid Root phone number, and no `MOCK_OTP_CODE`. |
| Abuse protection | OTP verification, password recovery and ZIP generation lacked separate request limits. | Apply independent route limits and HTTP gates. Process-local limits are not enough for multi-node deployments; use a WAF or shared rate-limit store such as Redis. |

The revised logout ends all of the user's sessions until a per-device session store exists. The previous behavior did not revoke the server token.

### Previously corrected areas reviewed again

- The current tree excludes runtime databases and obsolete scripts, and includes the `repo:public-check` gate. Static file controls protect the server executable and source map. Login and OTP have anti-enumeration tests.
- Student authentication and record ownership checks, a reserved Root identifier, server-side role resolution rather than trusting frontend or JWT role claims, single-use OTP and password-change revocation.
- Single-process atomic JSON persistence and rollback for support, registration and academic records.
- Isolated synthetic tests and the [standing contributor security policy](PERMANENT_SECURITY_POLICY_FA.md).

Source review and passing tests do not rule out other vulnerabilities. Future independent testing should cover import flows, database migration, multi-process concurrency, reverse-proxy controls, the browser extension and dependencies.

## Owner actions in GitHub — no change to the current VPS

### P0-A — Coordinate historical cleanup with GitHub Support

1. The repository owner should contact https://support.github.com/ privately about removing sensitive repository history and cached PR views for `mohammadrezamie/DarsChin`.
2. Explain that the repository changed from private to public; old history may have contained runtime data or scripts with credentials. The new `main` tree does not itself settle access to historical PR refs or cached views. Preserve the relevant historical references in the private support record, not by sharing credentials, sensitive files, hashes, or database samples in a public ticket or issue.
3. Ask Support which refs, cached diffs and downloadable files can be cleaned up, what commit metadata it needs, and how the work would affect historical PRs.
4. Removing data from HEAD, squashing, and deleting branches do not remove copies in prior refs, clones or forks. Consult https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository.
5. Do not force-push or rebase current `main`, or reconnect the current server, without a coordinated backup plan and owner approval.

### P0-B — Rotate credentials that may have been exposed

1. Privately inventory old credentials. Treat any still-valid Root or recovery credential, JWT secret, SMS/CAPTCHA key, deployment token or deploy key found in Git as exposed. Never publish the values in chat or a public issue.
2. Use the provider's official controls to revoke and replace affected credentials. Rotating `JWT_SECRET` invalidates sessions signed with the old secret. Rotate reused passwords wherever they were used.
3. Do not automatically delete databases, student data or backups. Before a fresh installation, make an encrypted backup and test restoration. Leave the old VPS-to-repository link alone until the new deployment is designed separately.
4. If old files actually exposed student information, assess the breach and applicable notification or legal obligations privately.

### P0-C — Verify GitHub repository protections as owner

1. In GitHub repository settings, open **Rules → Rulesets** and verify that `main` requires pull requests and the appropriate checks (historically `Typecheck / Tests / Build`), blocks force-pushes and restricts deletions. Choose review requirements that work for a single maintainer.
2. Check Secret Scanning, Push Protection, Private vulnerability reporting, and Dependabot alerts and security updates where available. Do not claim that a setting is enabled without inspecting it.
3. Use a nonsensitive test PR to verify that direct push to `main` and merging without green checks are blocked. Adapt CODEOWNERS review to the actual maintainer setup if used.
4. At this audit checkpoint, `GET /rulesets` returned no ruleset, and the branch-protection endpoint returned 403 for the integration. That did not establish the absence of all protections; recheck current owner-visible settings before making a present-tense claim.

### P0-D — Before a fresh VPS installation

- Use `NODE_ENV=production`, independent strong JWT/Root/recovery credentials, verified production SMS, HTTPS/TLS, IP and rate controls, a trusted proxy, data outside Git, backups and a rollback plan.
- Set `DARSCHYN_REQUIRE_EXISTING_DB=true` only after initial deployment and backup testing so a lost mount does not initialize sample data.
- JSON storage does not support multiple workers or replicas. Before scaling, move to a shared transactional database and shared rate limiter.
- Separately run `bun run verify`, `bun run smoke:api`, restart/persistence/restore checks, real mobile checks, unauthenticated API behavior, localhost/proxy tests, and authentication/OTP checks. A successful Vercel frontend does not verify the backend.
- Until these checks are complete, do not claim the environment is ready for public use with actual student data.

## Acceptance evidence

Record CI on the PR and `main`, independent storage-failure and rate-limit tests, and P0-A/B/C remediation as separate evidence. Leave [public issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4) open pending owner and Support confirmation. Do not copy confidential details into it.
