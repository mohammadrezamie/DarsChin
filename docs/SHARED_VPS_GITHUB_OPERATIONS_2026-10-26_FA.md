# Shared VPS deployment: October 26, 2026 evidence and boundaries

**Historical record, October 26, 2026.** This records what was checked on one DarsChin release. It does not report current VPS health, approve a change, or verify another service. Use the [current deployment and rollback guide](DEPLOYMENT.md) for a new authorized installation.

## What was observed

| Check | October 26 result |
| --- | --- |
| Exact release | `5a6c51fe5e5453057d664b96f70ce35bd15879b6`, merged in [PR #39](https://github.com/mohammadrezamie/DarsChin/pull/39). |
| Local acceptance | Windows and Bun 1.4.4 passed TypeScript, 197 tests, build, and isolated API smoke. That did not verify VPS startup. |
| Delivery | An immutable package was transferred rather than deployed from a Git checkout. Package SHA-256 recorded on both ends: `de8e29aa5aee13b2f86dbeb0b269e32fde3c3bd1535376d6b1a8be370169da4b`. Neither the managed Git remote nor an automatic VPS deployment was verified. |
| Target layout | The DarsChin release tree, `current` symlink, dedicated service account and systemd service, protected configuration, and external data directory were separate from neighboring services. The recorded upstream was `127.0.0.1:3001`; check the actual configured port in any new run. |
| Startup | The DarsChin process did not stay running. The check recorded 55 restarts, no listener, and a refused local health connection. A prior installer success label was incorrect: it only attempted HTTP verification after observing a listener. Root cause and operator containment were not verified in this record. |

See the dated [DarsChin tracking issue](https://github.com/mohammadrezamie/DarsChin/issues/40) for the original context. This is not a current incident status; a newer release needs its own evidence.

## What must remain independent

- Source, service identity, release directories, protected configuration, datastore, credentials, DNS, permissions, and deployment authority remain separate even on shared hardware. Do not copy private configuration, credentials or logs into GitHub.
- A green PR or functional Vercel frontend does not install or verify the Express service on a shared VPS. Do not introduce unattended VPS hooks, cron, or pull-and-restart scripts without explicit approval, exact-release verification, and rollback coverage. A manually authorized release must also be exact and reproducible.
- Use only a free loopback upstream and a separately authorized virtual host on the existing proxy. Do not take public ports from running services. Check configuration and TLS before exposing sign-in. Separate paths do not isolate CPU, memory, or I/O on shared hardware.

## Evidence required before calling a deployment healthy

1. Preserve and test a protected backup and restore plan. Use a reviewed, versioned installer against an approved target; the first installer was patched outside Git and was not a reusable verified installer in this record.
2. Check process state, exclusive expected loopback listener, and JSON health with both `status` and the intended `releaseSha`. A missing listener or failing probe is a failed deployment, not a skipped check.
3. Check repeated health probes and restart counts, sign-in and data persistence using synthetic records, and service isolation. Failure keeps public traffic disabled until resolved; leave neighboring services untouched.
4. Keep logs private and sanitized. Startup cause, rollback/restore, remote identity, TLS, CAPTCHA, and real-data readiness were not proven by this historical installation. Confirm these independently without assuming this record grants access to the server.

For operating instructions, use the [current deployment guide](DEPLOYMENT.md) and [self-hosting guide](SELF_HOSTING_OPEN_SOURCE_FA.md).
