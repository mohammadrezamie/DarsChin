# DarsChin security and demo data controls

A synthetic demo is not an installation approved for real use. This guide documents controls and historical changes; it does not certify a VPS, prove that all controls are deployed, or close the historical Git incident. Report issues through the [private disclosure policy](../SECURITY.md#reporting-vulnerabilities-privately).

## Credentials and version control

- Set a fresh high-entropy `JWT_SECRET` in a private, untracked environment file. Never commit populated environment files, tokens, SMS keys, passwords or hashes, recovery values, OTPs, real student data, or sensitive logs.
- Removing tracked data from `main` or adding `.gitignore` does not remove earlier commits, pull request references, or copies. See [issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4). Never repeat sensitive material as evidence in public.
- Synthetic fixtures and demo accounts are not credentials for real use. Do not migrate seed accounts or sample data into real student accounts.
- Review authenticated administrator responses and backups for private data and challenge, recovery, or token values. [PR #8](https://github.com/mohammadrezamie/DarsChin/pull/8) records an earlier response redaction change; its isolated test results do not verify any live deployment.

## Gate before onboarding real students

1. Use a dedicated service identity, private secret store, HTTPS, and a reverse proxy. Keep Node's listener off the public network.
2. Put persistent data outside the source checkout and Git.
3. Verify root identity, assigned roles, scope, and negative cross-account authorization on the authorized backend.
4. Verify production rejects debug credentials, default accounts, and mock OTP. Test approved SMS/OTP delivery, failure, and throttling separately.
5. Prove restore in an isolated location. On the named commit, verify restart persistence, access, rollback, and dependency review with real test evidence.
6. Keep personal identifiers and sensitive values out of the written evidence. See [deployment and rollback](DEPLOYMENT.md).

## Guest CAPTCHA

With `TURNSTILE_ENABLED=true`, Express verifies the token server-side, checks the operation and allowed hostname, and rejects a missing token or failed verification. In local SVG mode, sign-in and registration have short-lived single-use, action-specific challenges with attempt limits; the OTP-start path uses its own challenge. A checkbox or rendered image alone does not validate a request. Render the SVG using an image element rather than injecting untrusted markup.

The single-process JSON store and local challenge handling do not replace shared rate limiting, a WAF, or a suitable multi-instance service. Verify accessibility, local and hosted CAPTCHA, network reachability, and authorized SMS before onboarding; see [CAPTCHA acceptance](CAPTCHA_PRODUCTION_ACCEPTANCE_FA.md).

## Historical control record

These notes preserve earlier implementation decisions and test boundaries. Verify the current code and exact commit before relying on any behavior.

### October 26 and 28, 2026: challenge verification and session revocation

Earlier work added server-side Turnstile or local SVG verification and left SMS and reachability from Iran for separate field testing. Password reset or authenticated password change increments the stored `sessionVersion` to invalidate older JWTs; the initiating browser receives a new token. Legacy tokens without the version claim follow the compatibility path only for accounts whose session version has not changed. The work did not verify a multi-server or iPhone deployment. See [the SMS and challenge design record](TAKIN_REFERENCE_SMS_CAPTCHA_FA.md) for historical configuration and acceptance boundaries, and [the session record](AUTH_SESSION_REVOCATION_FA.md) for revocation.

### November 1, 2026: independent installation

Public source does not grant access to the owner's server or data. `owner_only` restricts protected APIs to the authenticated root and blocks new registration; it does not hide static assets or the demo. Apply an independent reverse-proxy access boundary if the whole hostname must be private. Deliberately configure `DARSCHYN_REQUIRE_EXISTING_DB` and `DARSCHYN_REGISTRATION_OTP_REQUIRED`. See [self-hosting](SELF_HOSTING_OPEN_SOURCE_FA.md).

Changing the root password in an environment file does not replace an existing stored verifier. Follow the authorized offline procedure in that guide: stop all writers, verify the unique root, protect a backup, and rotate the stored verifier and session version. This report did not perform that operation. SMS keys, deployment tokens, and other credentials require separate owner action.

### Related durable controls

| Area | Historical control or requirement |
| --- | --- |
| Environment templates and artifacts | Example files exclude credentials and operational contacts. Current-source and archive checks are not Git history cleanup. See [environment configuration](ENV_CONFIGURATION_FA.md). |
| Delegated administrator identity | Normalize mobile numbers, reject duplicates and weak passwords, invalidate old sessions after sensitive changes, and roll back failed writes. |
| Evaluation and internal errors | Validate identifier arrays before evaluating and return generic HTTP 500 responses without raw exceptions, paths, stack traces, or student records. Test with synthetic sensitive-looking values only. |
| Sync history | Root can inspect across scopes. Delegated administrators see only their own jobs or those in explicit authorized scopes. Restrict raw reconciliation errors to root. |
| Authentication throttling | Bound failed-attempt tracking by retention and size. Process-local tracking is not a replacement for shared rate limiting or CAPTCHA. Guest OTP requests for missing/inactive accounts must not disclose account presence, send an SMS for a fake challenge, or allow it to issue a token. The historical response design did not eliminate all timing side channels. The [guest limits and startup record](GUEST_API_ABUSE_STARTUP_GATE_FA.md) distinguishes process-local controls from deployment health. |
| Retired authentication tooling | Executable legacy scripts were removed from the then-current tree and guarded against restoration. Old commits, pull requests, and forks are separate; rotate exposed credentials independently. |
| Import staging and support | Roll back import batches, import records, support messages, or state changes on failed storage. Use random UUIDs for message and ticket records, private no-store responses, and redacted failures. These single-writer JSON guarantees do not apply to multiple writers. |
| Backups and global administration | Backup and restore require verified root rather than a delegated backup permission. The global student directory and final-semester override remain root-only until full scoped controls are available. Audit without recording private free text and roll back on failed storage. This does not define an academic rule. |
| OTP and audit durability | Persist challenge state before sending. Consume OTP and store its audit together before issuing a token. Storage failure must not consume an in-memory code or issue an unaudited token. |
| Sign-in and public assets | Keep unknown, inactive, and incorrect-password login responses indistinguishable at the interface. Do not open real registration without verified phone ownership. Keep server bundles, maps, and environment files outside public serving paths. |
| Extension ZIP and private downloads | Build the ZIP only from `extension/public-files.json`, without unlisted files or symlinks. Require durable audit logging before private export delivery. Direct asset routes have their own gate; a correct ZIP does not verify public HTTP. See the [dated allowlist evidence](PUBLIC_STATIC_ALLOWLIST_SECURITY_20261101_FA.md#verification-and-limits). |

## Open owner-side actions

Historical Git cleanup, a potential Support case, rulesets, secret scanning, and credential rotation need independent evidence and, where appropriate, the owner's authorization. Track them using the [owner security checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md#1-review-protections-and-access) and [issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4). This guide does not change settings or close any work.

Write new GitHub security documentation in English under the [current publication policy](GITHUB_PUBLICATION_LANGUAGE.md). The [earlier Persian-only authoring policy](PERSIAN_DOCUMENTATION_STANDARD_FA.md) is historical; the Persian application and existing genuine fixtures are unchanged.
