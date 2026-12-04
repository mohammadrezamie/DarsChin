# DarsChin owner security checklist

**Created November 1, 2026.** This is an operator checklist, not proof of completion or permission to change anything. Verify the current repository and [incident tracking issue](https://github.com/mohammadrezamie/DarsChin/issues/4) first. Record confirmed, outstanding, and unverified items separately. Do not copy secret values, student identifiers, private files, raw logs, or unredacted screenshots into GitHub or ordinary chat.

Start with the [repository security policy](../SECURITY.md), [historical runbook](SECURITY_INCIDENT_RUNBOOK_20261101_FA.md), and [technical audit](SECURITY_COMPREHENSIVE_AUDIT_AND_OWNER_ACTIONS_20261101_FA.md). Keep the existing server, database, integration and neighboring services unchanged unless an authorized operator approves a distinct plan.

## 1. Review protections and access

- [ ] Verify actual branch rules for `main` from the owner account. Assess requiring PRs and the current exact CI check, blocking unauthorized direct pushes, force pushes and deletion, and minimizing bypasses. Select the actual recent green check, not a guessed job label.
- [ ] Review the practical effect of approval requirements and up-to-date branch settings before enabling them, especially for a single-owner repo or limited CI. Verify positive enforcement through a harmless review and settings evidence; never test by force-pushing to main.
- [ ] Verify secret scanning, push protection, Dependabot alerts/security updates and private vulnerability reporting where supported. The checked-in Dependabot file and security policy do not prove account settings. Check the private reporting form without submitting a fabricated report.
- [ ] Review collaborators, apps, deploy keys, webhooks, workflow permissions and credential inventories with least privilege. Keep the existing server integration unchanged at this stage and record only non-sensitive status.
- [ ] Record the target, actual control state, check name, test outcome and date. The historical API returned an empty ruleset list and did not verify branch protection. That is not current evidence. If settings are missing on mobile, use the browser's desktop view and confirm current labels.

See [GitHub ruleset guidance](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository).

## 2. Verify historical publication scope

- [ ] Identify remaining GitHub-controlled historical exposure privately and use [GitHub's sensitive-data guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). Support contact is an owner action or requires explicit authorization. Share only necessary, reviewed non-secret evidence; never invent commit/rewrite records.
- [ ] Confirm which internal references and cached views were checked. Review published artifacts, archives, forks and independent copies separately. Deleting a branch or seeing a clean current checkout does not prove historical content is gone.
- [ ] Keep ticket references and evidence private if they disclose sensitive locations. Record what the owner or GitHub verified and note any surfaces outside their control.
- [ ] Do not rewrite refs, force-push, mass-delete branches/PRs, change the existing remote, or operate on a live dataset without a separately approved backup and recovery plan.

## 3. Revoke exposed credentials and sessions

- [ ] Prioritize clearly exposed, still-active credentials; do not wait for unrelated audit work. Identify affected owners, consumers and permissions in a private inventory outside Git. Review root/recovery values, signing keys, SMS/OTP/challenge, GitHub and deployment credentials.
- [ ] Use the authoritative issuer/operator to revoke or rotate affected values, keep replacements unique, and account for legitimate consumers and sign-in disruption. Do not automate changes to the existing server connection from this checklist.
- [ ] Verify old credentials and sessions cannot be used and replacement credentials work in the appropriate authorized environment. A password change is not by itself proof that all old sessions are invalid. Keep only dates and verified outcomes, never secret values.
- [ ] If personal records may have been exposed, have the responsible owner assess scope, handling and any notification obligations privately.

## 4. Prepare a separate installation only after approval

- [ ] Protect a backup outside Git and rehearse restore in isolation. Use independent staging, synthetic data and separate private configuration. Keep existing application and database connections untouched.
- [ ] Verify exact release, HTTPS, proxy and loopback isolation, private logs, durable data and rollback. Use the documented missing-volume guard after verified initialization. Do not run multiple independent writers against the single-file JSON store.
- [ ] Exercise test data, mobile/desktop onboarding, OTP and human verification, scoped access, session revocation, restart, backup and restore, and a matching health/release result. A frontend preview does not qualify the backend. See [deployment and rollback](DEPLOYMENT.md) and [self-hosting](SELF_HOSTING_OPEN_SOURCE_FA.md).
- [ ] Any review of retiring the old installation or moving its integration requires a separate owner decision after staging acceptance. No automatic cleanup or cutover follows from documenting this checklist.

## 5. Maintain evidence

- [ ] Check the exact PR commit and resulting main commit. Review dependency and secret alerts periodically, and test changes with synthetic data before authorized deployment.
- [ ] Review private data downloads, delegated access, new extension versions and external integrations for boundary, failure, and retention behavior. Unverified academic policies still require separate source and owner approval.

When reporting status, distinguish directly verified, owner-reported, and unknown. Give the next step with current UI labels rather than restating the whole list unless requested. **Do not close the incident without independent evidence for repository protections, qualified historical remediation, and revocation where applicable.** A passing CI run does not satisfy those conditions.
