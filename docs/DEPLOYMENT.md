# DarsChin deployment and rollback guide

**This is not permission to change the existing VPS.** The owner asked to preserve the current repository and server connection. Plan a separate installation and obtain authorization and a verified backup before operating on any environment.

## Separate staging and production

See [staging and production isolation](../deploy/STAGING_AND_PRODUCTION_FA.md) for the staging service, exact commit requirement, and HTTP readiness probe. Review the current script before using its preflight:

```bash
bun run deploy:gate --target staging --sha <FULL_SHA>
```

Without execution options, the gate inspects the target. Its `--check` option probes HTTP over loopback and does not by itself deploy or restart. For the canonical direct-systemd targets, add `--systemd --samples 5` to check process identity and restart stability alongside HTTP. The production gate checks staging first. No command reads environment values or changes units. Ports in examples do not prove which port a VPS uses. A successful React/Vite preview is not evidence that Express or the database is running. The [October 26 deployment record](SHARED_VPS_GITHUB_OPERATIONS_2026-10-26_FA.md#what-was-observed) shows why a tested package, installer exit message, and healthy service are separate checks. The full product needs a stable Node.js service, a writable persistent data path, and HTTPS.

## Prepare an authorized installation

- Choose an isolated Node.js-compatible host, DNS, and TLS. Use a separate service account, a least-privilege private data directory, and protected configuration. Bind to a free loopback address and port with `HOST` and `PORT` to avoid affecting other services. Verify the actual path, upstream ports, domain, and release using `deploy/` and the [shared VPS guide](VPS_SHARED_DOMAIN_FA.md).
- Start with clean synthetic data or restore a reviewed backup. Never expose a seeded account with a predictable password.
- Set fresh, strong instance-specific `ROOT_OWNER_MOBILE`, `ROOT_OWNER_PASSWORD`, `ROOT_OWNER_RECOVERY_KEY`, and `JWT_SECRET` before first boot. Changing the environment after database creation does not necessarily create or update the root account.

## Test the exact revision in isolation

```bash
bun install --frozen-lockfile
bun run verify
bun run smoke:api
```

Use a temporary database and synthetic accounts. Record the full commit and real checks. Inspect the extension package and generated files; do not accidentally commit ZIPs, backups, or real data. Only run smoke checks against an isolated service.

After verification, build in a separate environment:

```bash
bun run build
```

Install the tested output in a versioned release directory. Keep the persistent datastore outside that directory so switching releases does not replace it. Use `systemd` or another suitable process manager, and run Node.js behind Nginx and HTTPS rather than exposing the process directly.

## Staging acceptance

- `/api/health` returns JSON rather than frontend HTML. Its displayed version string does not necessarily prove the deployed commit.
- Verify synthetic sign-in, administrative access, saving a synthetic student plan, and rejection of unauthorized requests.
- Verify state survives restart, and unknown `/api/...` routes return a JSON 404.
- Confirm outputs and logs contain neither secrets nor student data.
- Check authenticated extension downloads and private download audit behavior in the authorized test scope.
- Complete a backup restore and privacy/security review before enrolling any real account.

## Rollback and limits

On incident, stop writes and take a protected backup. Return the application to its last verified release, then check health, sign-in and persistence. **Do not automatically downgrade or overwrite the database.** It may contain newer records or use a different schema. Any database restore or migration needs compatibility checks, a verified backup, and approval.

The JSON datastore is not safe with multiple independent writers; replicas require a transactional datastore. Live SMS/OTP and the legacy Educationalyar extractor need dedicated credentials or an authorized source and independent acceptance. Short downtime depends on prior preparation and a verified release; this guide makes no claim that any live server, DNS, service, or database was changed.

See the [owner checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md) and [security issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4).

## Release evidence inventory

Before staging, promotion or announcement, use the [initial-release evidence gate](VAHEDCHI_RELEASE_READINESS.md). It checks local declarations for the same SHA and freshness; it is not independent verification or permission to deploy. The live loopback check rejects redirects and overlapping configured paths.

## Production stop and restart boundary

The direct production Node process handles SIGTERM/SIGINT, marks HTTP admission as draining, cancels the periodic SMS schedule and waits for the current admitted dispatch and HTTP listener closure. New requests that still reach the middleware receive a non-cacheable 503 with connection close. The application drain deadline is 15 seconds, inside the example systemd stop window of 20 seconds. A failed/deadline drain exits nonzero; a successful listener/dispatcher drain allows remaining Node handles to finish naturally rather than forcing exit zero. The external process manager still owns the final stop deadline. This is not a guarantee of all disconnected HTTP handlers completing, provider delivery or data survival through power loss/SIGKILL. An interrupted SMS claim remains ambiguous under the existing queue recovery rule; never automatically resend it. No explicit data flush or backup is substituted for existing durable writes. Verify restart and existing-store health in authorized staging before promotion; do not test shutdown against production without approval.

## Exact-SHA filesystem metadata and bounded loopback verification — December 14, 2026

For the canonical direct-systemd deployment, an authorized operator can add `--filesystem` to `--check --systemd --samples 5`. This read-only option checks metadata of each configured release root, data directory, environment file and current symlink, requires an exact SHA directory and a direct current link to it, rejects symlink ancestors, hard-linked environment files and equal filesystem identities, and repeats observations during HTTP sampling. Production checks staging first, refuses cross-target inode aliases and rechecks staging metadata at the end. No environment file or database contents are opened, no real data is logged, and no service or path is modified. It does not prove nested mount isolation, permissions of every file, socket ownership, release artifact integrity, backup restore, or absence of changes between observations. Only the canonical direct-systemd layout is covered; no change to Docker semantics. The HTTP probe now requires no-store, bounded valid UTF-8 JSON (64 KiB), matching health SHA and a proper JSON failure envelope; errors do not print response bodies or transport details. No live host was inspected. Keep independent staging isolation and other operational evidence pending until authorized operator verification.

## Required CI job and independent operational evidence — December 14, 2026

The operator-only `release:ci` diagnostic now reads the six exact-PR workflow runs and the 12 required jobs (quality, two authentication, two demand, four browser preview, one relational research and two study). It checks the required substantive steps against the reviewed workflow names; missing, skipped, failed, malformed, stale, wrong-revision, duplicate or unexpected jobs cannot produce `ciEvidencePassed: true`. It uses the public latest-jobs filter; a retained successful earlier job attempt is accepted only for the same run and exact PR head, and missing earlier jobs fail closed. It rechecks the run list and PR after job observation so a newly observed rerun or changed revision requires a new inspection. `allRequiredRunsPassed` describes run metadata only; CLI exit 0 now also requires `allRequiredJobsPassed`. The fixed-origin GET diagnostic reads no credentials, does not fetch artifacts or job logs, and does not attest the tested merge tree, artifact contents, branch protection, review or deployment. GitHub PR association metadata may reflect current refs; independently compare the actual checkout/merge SHA and reviewed tree before integration. A change after final observation remains possible. Rate limits or unavailable endpoints fail closed; no bypass.

The local declaration inventory additionally requires separate `exact-integration-review`, `staging-filesystem-layout`, `production-systemd-stability`, `production-filesystem-layout` and `production-public-origin` evidence. These are conservative proposed operating requirements for the existing direct-systemd contract, not live verification. Regenerate the template and transfer only independently reviewed same-SHA entries; missing rows block the appropriate phase. Staging evidence cannot qualify production; CI does not fill the inventory automatically. No release authorization or live checks are granted by the diagnostic. No dependencies or workflows changed.


## Explicit VAHEDCHI phase-one operational build

`bun run build:vahedchi-phase-one` builds the existing Express server and new client visual shell with real-service routing, not a synthetic Pages or Vercel preview. It forces demo/research flags off and preserves the installed-app identity, existing origin, paths, account storage and API contracts. The normal `bun run build` remains the rollback build. Run the exact-head dual-mode auth browser gate and existing release evidence checks before selecting this output on staging. This command does not deploy, migrate a database, change DNS, publish the unapproved portrait, or validate live SMS. Never promote the synthetic preview to the live service. The user authorized phase-one publication December 14; actual environment and staging evidence still needed.
