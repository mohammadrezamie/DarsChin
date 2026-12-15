# Independent DarsChin staging and production environments

**Design record: October 26, 2026.** Code and sample environment files were present in the repository; this record did not install anything on the VPS or publish a production release.

The design followed a **read-only** review of `mohammadrezamie/tnacompany` and its `inplace-deploy.sh`, `release-deploy.sh`, `smoke-check.sh`, and `DEPLOY_CONTRACT.md`. It adapts the dry-run default, exact commit SHA, backups, persistent-data isolation, health checks, and rollback principles. It does not copy Laravel/PHP/MariaDB scripts directly into a Node/Express and JSON installation. **No TakinTech repository files were written.**

## Environments

| Setting | Staging | Production |
| --- | --- | --- |
| Data | Disposable synthetic data only | Real data only after launch approval |
| Service | `darschyn-staging.service` | `darschyn.service` |
| Listen address | `127.0.0.1:3002` | `127.0.0.1:3001` |
| Releases | `/opt/darschyn-staging/releases` | `/opt/darschyn/releases` |
| Symlink | `/opt/darschyn-staging/current` | `/opt/darschyn/current` |
| Data directory | `/var/lib/darschyn-staging` | `/var/lib/darschyn` |
| Environment file | `/etc/darschyn/staging.env` | `/etc/darschyn/darschyn.env` |

The reference configuration is `deploy/targets.json`. The sample staging unit and environment are `deploy/darschyn-staging.service.example` and `deploy/.env.staging.example`. Use a separate Linux account for staging. Staging deliberately uses `NODE_ENV=production` to test production safeguards, **while keeping data and all credentials separate**. Before setup on a shared VPS with limited memory, an operator must verify resource limits and ports. Do not expose the Node service directly to the internet.

## Commands independent of GitHub Actions

```bash
bun run qa:full
FULL_SHA=$(git rev-parse HEAD)
# Dry run only: no network request and no server changes.
bun run deploy:gate --target staging --sha "$FULL_SHA"
# Read-only GETs on the same host, only after an authorized manual staging install.
bun run deploy:gate --target staging --sha "$FULL_SHA" --check
# After manual production deployment, verify the same SHA on staging and then production.
bun run deploy:gate --target production --sha "$FULL_SHA" --check
```

`deploy:gate` **does not deploy**. Without `--check` it only reports paths, SHA, and dry-run mode; there is no `--apply`. With `--check` it sends GET requests only to `127.0.0.1`, checking version agreement, JSON health and a JSON 404 for an unknown API route over multiple rounds. It exits nonzero if staging is down, a SHA is different, HTML replaces JSON, or ports overlap. Run `--check` **on the host where the services listen on loopback**. Add `--systemd --samples 5` for the direct-systemd targets to require active/running state, expected service account and working directory, and unchanged PID, invocation ID and restart count before and throughout the HTTP sampling. Samples are spaced two seconds apart in this mode. This is a short observation, not an uptime SLA, socket ownership check or proof of historical stability. An isolated sandbox can verify only a simulation set up inside that sandbox.

## Proposed operating sequence

1. Verify the exact SHA in a development environment or sandbox, then run `bun run qa:full` for TypeScript, Vitest, build, and API smoke. **Never test against a real database file.**
2. Build the release under its full SHA, separate from persistent data. Use locked dependencies, a verified build, and environment-specific credentials. Do not copy production data into staging.
3. Before changing production, take a scoped backup of **DarsChin data only** and test restore on a temporary copy. Record the current SHA and how to return to a healthy release. Switch the release symlink only after build and verification, with a documented rollback and owner approval. Rolling back code must never automatically erase or roll back a possibly newer database.
4. Publish the tested SHA to staging and pass its gate. With owner approval, promote **the same SHA** to production and pass the production gate.
5. An HTTP response alone is not evidence of system stability. The record refers to the distinct P0 work in [PR #42](https://github.com/mohammadrezamie/DarsChin/pull/42) for diagnosing actual restart loops and checking systemd after review, testing, and integration.

## Limits and boundaries

- **Without VPS access, make no claim that the installation works, the restart loop is fixed, or either real environment is active.** The original change introduced gate tooling and examples only. Creating systemd, Nginx, DNS, or TLS configuration or deploying production requires separate owner approval.
- The direct-systemd production and Nginx examples now agree with `targets.json` (3001 production, 3002 staging). The older 3000 example is historical. Docker Compose keeps its independent container port and host mapping. **Verify the actual installation and free ports before any operational change.**
- In the architecture recorded here, Vercel Preview covered Vite and the frontend only. It was not a replacement for a complete Express staging environment.
- While JSON storage is single-process, do not run multiple Node processes over **one data directory**. Never share credentials between the two environments.
- `deploy:gate` does not change TakinTech code, database, environment files, or Nginx, and does not open TakinTech paths for writing. Regression tests cover this boundary.

## Exact-SHA filesystem metadata and bounded loopback verification — December 14, 2026

For the canonical direct-systemd deployment, an authorized operator can add `--filesystem` to `--check --systemd --samples 5`. This read-only option checks metadata of each configured release root, data directory, environment file and current symlink, requires an exact SHA directory and a direct current link to it, rejects symlink ancestors, hard-linked environment files and equal filesystem identities, and repeats observations during HTTP sampling. Production checks staging first, refuses cross-target inode aliases and rechecks staging metadata at the end. No environment file or database contents are opened, no real data is logged, and no service or path is modified. It does not prove nested mount isolation, permissions of every file, socket ownership, release artifact integrity, backup restore, or absence of changes between observations. Only the canonical direct-systemd layout is covered; no change to Docker semantics. The HTTP probe now requires no-store, bounded valid UTF-8 JSON (64 KiB), matching health SHA and a proper JSON failure envelope; errors do not print response bodies or transport details. No live host was inspected. Keep independent staging isolation and other operational evidence pending until authorized operator verification.
