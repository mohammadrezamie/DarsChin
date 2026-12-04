# Public source readiness: November 1, 2026 audit record

**Historical audit and owner decision.** The owner chose to keep DarsChin public and open source. That did not grant access to any instance, account or data. The earlier options of making the repository private or publishing a replacement repository are historical alternatives, not present-day instructions. See the [security policy](../SECURITY.md) for private reporting and the [operating guide](SELF_HOSTING_OPEN_SOURCE_FA.md) for independent installations.

## What was confirmed in November

- The audit identified a previously tracked operational database snapshot. Treat non-demo or uncertain records as confidential; do not copy them into documentation, logs, issues, or fixtures.
- The first containment PR removed the database from the main tip and added a tracked-source guard. The follow-up PR tightened root identity and several import, support, sync, and delegated-administrator boundaries. The historical records identified these as PRs 72 and 73. The latter recorded 424 checks on the PR and a successful main workflow. These verified code changes, not credentials, the VPS, or complete repository history.
- Seven earlier open branch tips were checked separately, then cleaned by forward commits. No history rewrite was performed. Tip cleanup neither recalls earlier copies nor certifies cached views, forks, tags, or internal pull-request references.
- The initial publication review had not established a green CI gate on the audited old revision. A workflow entry without executed steps was insufficient to diagnose the failure or attest to release readiness.
- Registration changes stored new recovery values as verifiers rather than plaintext and reduced identifying information in audit text. That did not rotate legacy secrets or establish verified phone ownership in a live deployment.

## Keep the evidence scoped

| Evidence | What it establishes | What it does not establish |
| --- | --- | --- |
| Clean tracked-source gate | The checked tree does not contain blocked paths or recognized sensitive patterns covered by the guard. | No secrets in unrecognized formats, archives, older commits, or other refs. |
| Successful isolated verification | Tests used synthetic inputs and the referenced source revision. | Live data safety, deploy status, or acceptance of a later revision. |
| Valid backup and restore rehearsal | The approved isolated backup and data path can be restored. | That an arbitrary older database can safely replace live records. |
| Published source and MIT license | Public code availability and the documented license. | Permission to share institution, account, configuration or student data. |

The historical tracked-source guard checked filenames and recognized signatures, and errors reported the path and pattern category, not matched values. Check the actual current [public-source script](../scripts/check-public-source.cjs) before relying on its coverage. A skipped gate is not a passing gate.

## Remaining work requires current evidence and authorization

- Review sensitive content privately and restrict access. If historical values may still be usable, have the authorized owner independently revoke or rotate affected credentials and sessions. Do not copy possible secrets into public evidence.
- Keep production data out of Git and preserve independently tested backups. Do not assume deleting a source path migrates an instance's database or grants permission to touch a live system.
- Review affected branches, commits, tags, artifacts, and archived publication surfaces independently. Do not reintroduce a removed snapshot while integrating older work.
- Do not rewrite history, force-push, change visibility, alter live settings, or contact GitHub Support on the strength of this record. Any remedial project affecting refs, clones, open reviews or deployments needs coordinated plans, a verified backup and explicit approval.
- Read [current security controls](SECURITY.md), [owner actions](OWNER_SECURITY_ACTION_CHECKLIST_FA.md) and [repository maintenance guidance](REPOSITORY_MAINTENANCE.md) for the next authorized review. This archived record does not close any incident or certify current support, repository settings, or production.

Use the actual current workflow and the exact tested commit for any new decision. An observed quota, workflow trigger, or branch protection configuration from 2026 is not a current guarantee.
