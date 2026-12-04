# Public repository incident runbook: November 1, 2026

**Historical checkpoint with current verification boundaries.** The repository is public; this does not establish that the previously reported exposure has been resolved. Never publish passwords, credential verifiers, recovery values, tokens, student identifiers, raw snapshots, private logs, or pointers that would make sensitive historical copies easier to find. Start with the [repository security policy](../SECURITY.md) for private reporting.

## 1. Historical references and publication scope

The November review confirmed removal from the then-current source tree and compared 22 other ordinary branch tips with the rebuilt ancestry. That was an ancestry check, not a content audit of every Git object. Metadata for seven closed, unmerged historical pull requests still existed. A normal branch replacement does not verify removal from internal pull-request refs, cached views, forks, or independent copies.

If a fresh private audit identifies a remaining GitHub-controlled surface, the owner can review [GitHub's sensitive-data removal guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). Support outreach requires explicit owner authorization and already-reviewed, minimal evidence. Never invent a rewritten commit identifier or submit secret values or screenshots. See the [history and backlog record](PUBLIC_HISTORY_RECOVERY_20261101_FA.md) for the distinction between discarded old code and retained design intent.

## 2. Live credentials and sessions

The review did not verify live revocation or rotation. The authorized operator must independently identify affected credentials and sessions. Assess passwords/recovery verifiers, signing keys, SMS/OTP and challenge provider credentials without copying their values into GitHub. A password reset is not proof every old token is invalid; verify the current revocation design and authentic session behavior separately in an authorized environment.

Protect and test backups outside Git before a live change. A new approved installation should use separate private configuration and fresh credentials, not retired source snapshots. The period's code work addressed rollback on failed authentication storage and generic error responses; synthetic failure tests did not rotate anything on a real host.

## 3. Repository configuration

The historical ruleset query returned an empty list, and branch-protection details were not available to the integration. That did not prove the absence of every protection, then or now. Verify actual protections and exact required checks from an authorized account before relying on them. Review least-privilege workflow permissions, pull-request and force-push controls, scanning/push protection, and private vulnerability reporting as distinct settings. The existence of a policy file does not configure them.

Maintainers can use [GitHub ruleset documentation](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository) and [private reporting documentation](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository) for an approved review. No settings, remotes, deployments, or other repositories were changed by this documentation update.

## Closure evidence

Track branch/reference verification, authorized revocation, actual settings, and deployment checks separately in the [owner checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md). Keep incident details in private channels. A clean candidate or green CI is not evidence that historical copies are gone or that a live installation is secure. This archive does not close an incident or authorize a server operation.
