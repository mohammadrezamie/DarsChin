# Public extension and demo assets: November 1, 2026 allowlist record

**Historical security change, November 1, 2026.** This record describes the DarsChin application boundary introduced at the time. It does not certify current deployment, repository history, or any live server.

## Why the boundaries differ

A download archive allowlist is not a public HTTP route allowlist. The old ZIP builder selected approved entries, while the application's static serving configuration exposed directory contents more broadly. Merely denying dotfiles does not distinguish an approved browser asset from a backup, private configuration, or server build output.

## DarsChin's recorded contract

| Surface | Intended public content |
| --- | --- |
| Extension assets | Only regular files explicitly listed in `extension/public-files.json`. The manifest of allowed filenames is not itself a public extension asset. Unlisted entries are not served. |
| Mock portal | Only the intended synthetic demo page and its supported root URL. Neighboring files are not implicitly public. |
| Archive generation | Use the explicit public asset list, and reject links that resolve outside the approved extension root. Packaging and direct delivery have separate enforcement. |

The historical implementation checked canonical file location and type against the approved root. Files outside that scope, including through intermediate links, do not become public merely because they are reachable on disk. Preserve that boundary when adding assets; never copy private configuration, backups, logs, or operational data into a published directory or delivery archive.

## Verification and limits

The [static-asset gate tests](../tests/approved-static-asset-gates.test.ts) exercise approved content, refused synthetic extras, and wiring of the defensive checks in the Express application. These tests run against disposable fixtures and do not inspect a live server. Review public-source integrity and the built asset list separately from application tests.

This work did not revoke previously published files, sanitize historical Git or PR references, rotate credentials, or change hosting or repository settings. Public builds and a passing test suite do not resolve those separate owner actions. See the [security controls](SECURITY.md), [owner checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md), and [DarsChin issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4).
