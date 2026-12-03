# Historical DarsChin repository audit, October 24, 2026

This is a dated source review, not current test or pull request status. The repository was private at the review and later became public by owner decision. Verify the current state in GitHub before acting.

## Findings at the time

| Historical finding | Evidence then | Decision or follow-up |
| --- | --- | --- |
| Root README missing on main | Main tree on October 24 | PR #3 proposed installation and contribution guidance; check the current README independently |
| Local `JWT_SECRET` setup insufficiently documented | Auth middleware and old environment template | Name the setting and document private generation without committing a real value |
| JSON database tracked in Git | Former `data/darschyn-db.json` path | [Issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4) tracks classification and safe historical remediation |
| Multiple development PRs open | Historical PRs #1, #3, and #5 | Recheck those statuses before relying on this snapshot |
| Large PR not green in Actions | Two verification errors at the time | A Vercel preview does not replace TypeScript, tests, or API checks |
| Some admin exports included sensitive information | Historical user/backup exports | PR #5 and later corrections addressed removal of recovery details and temporary challenges |
| Main branch protections incomplete | Settings on that date | Verify ruleset and actual enforcement through the owner checklist |
| Old source and artifacts needed review | Extension versions, one-off scripts, duplicate pages | Trace build and release references before deleting files that only appear redundant |

## Priorities proposed in that audit

1. Classify data in the old database and address the repository incident.
2. Run the large PR's checks in an isolated environment without production secrets.
3. Verify sync against authorized data, API permissions, and behavior on storage failure.
4. Apply main protection only after confirming its executable test gate is dependable.
5. Trace build and publication before cleaning ZIP files and older copies.

## Limits and current reference points

The audit itself did not change production, remove user data, rewrite history, rotate credentials, change academic rules, or publish a release. TypeScript and build execution were not part of that read-only source review.

Since the repo became public, some older PRs have merged or closed and newer runs were recorded at exact SHAs. Consult the [documentation index](INDEX.md), [owner decision log](OWNER_DECISIONS_FA.md), [owner action checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md), and current CI for newer evidence.
