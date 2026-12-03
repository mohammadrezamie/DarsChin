# Self-host DarsChin

**Original guide:** November 1, 2026. This guide describes an independent installation. It is not evidence of a live deployment or permission to change an existing server.

## Public source, private installations

DarsChin's source is public under the [MIT License](../LICENSE). Accounts, credentials, data, and access to an installation are separate. You do not have to fork the public repository or create a second codebase to keep installation data and the API private.

- Use `mohammadrezamie/DarsChin` as the upstream. Use a separately verified revision for each installation.
- Give every installation its own JWT secret, root credentials, domain, persistent volume, SMS configuration, and other private keys. Never share an installation database or commit mutable data.
- `DARSCHYN_ACCESS_MODE=owner_only` restricts server APIs to the authenticated root account and disables new registration. `multiuser` supports independent multi-student installations subject to the normal registration gates.
- Static pages and the frontend demo remain public under `owner_only`. To restrict the entire domain, use a tested reverse-proxy access control, an IP allowlist, or a private VPN/tunnel. Hiding UI controls is not access control.

## Choose the right Compose setup

| Host | Setup |
| --- | --- |
| Dedicated host with free ports 80/443 | Build the app and the bundled Caddy HTTPS proxy. |
| Shared host with Nginx or another public proxy | Run only the app. Bind it to a free loopback port, and use the authorized existing proxy configuration. Do not start the bundled proxy. |

### Prepare private configuration

On a new, authorized host only:

```bash
git clone https://github.com/mohammadrezamie/DarsChin.git
cd DarsChin
cp deploy/.env.vps.example deploy/.env.vps
chmod 600 deploy/.env.vps
```

Fill in the private file on the host. Never overwrite a working installation from the example or publish the populated file.

- Set fresh independent values for `JWT_SECRET`, `ROOT_OWNER_MOBILE`, `ROOT_OWNER_PASSWORD`, and `ROOT_OWNER_RECOVERY_KEY`.
- Set `DARSCHYN_RELEASE_SHA` to the exact verified revision. Choose `owner_only` or `multiuser` for this installation. Use `DARSCHYN_REQUIRE_EXISTING_DB=false` only for an approved first boot. After validating persistence and backup restore, keep it `true` so a missing or corrupt database causes a safe stop.
- Enable `DARSCHYN_REGISTRATION_OTP_REQUIRED=true` only after validating an approved SMS provider and the ownership checks. With OTP off, public account creation in the production app is refused; that setting does not validate a phone number.
- Set `DARSCHYN_DOMAIN` and `ACME_CONTACT_EMAIL` only for the dedicated Caddy proxy. Verify DNS and TLS before exposing real sign-in.

### Dedicated host with Caddy

Review the [deployment and rollback guide](DEPLOYMENT.md), then validate the Compose configuration on the authorized target before starting it:

```bash
docker compose --env-file deploy/.env.vps config -q
docker compose --env-file deploy/.env.vps up -d --build
docker compose --env-file deploy/.env.vps ps
```

The example runs Node with Caddy HTTPS and a named volume mounted at `/app/data`. Do not use this command on a host where a running service already owns 80/443.

### Shared host with an existing proxy

Read the [shared-host guide](VPS_SHARED_DOMAIN_FA.md). Verify that the existing proxy upstream, TLS, and loopback port are correct; never overwrite a live virtual host from this example. Only the app is started below. The `proxy` service stays stopped, and Caddy's domain/email values can stay empty.

Set `DARSCHYN_LOCAL_PORT` in `deploy/.env.vps` to the chosen free loopback port. The overlay defaults to `3000`; the health command below uses `3001` **only when the private file explicitly sets `DARSCHYN_LOCAL_PORT=3001`**.

```bash
docker compose -f compose.yaml -f compose.pilot-ssh.yaml \
  --env-file deploy/.env.vps config -q
docker compose -f compose.yaml -f compose.pilot-ssh.yaml \
  --env-file deploy/.env.vps up -d --build darschin
curl -fsS http://127.0.0.1:3001/api/health
```

The named `darschin-data` volume is independent of Git. Verify volume ownership and persistence before maintenance. Never run `docker compose down -v` against real data. Keep all single-file JSON writes in one Node process.

## Update the same installation

1. Take a protected backup and test restore in a separate private environment. Never put a real database in public CI.
2. Choose the exact green revision and verify the private environment and persistent volume. For an authorized installation that tracks `main`, update the existing checkout with `git pull --ff-only origin main`, then verify it matches the approved SHA before building.
3. Rebuild only `darschin` using the approved Compose files, not unrelated host services. Verify that health reports the expected `releaseSha`, and check sign-in, authorization, restart persistence, and neighboring services.
4. If a rollout fails, use the protected previous release and approved rollback plan. Do not restore or downgrade the database without a separate compatibility assessment.

Uncoordinated history rewrites break deployments that follow `main`. Before considering a rewrite, coordinate clones, pull requests, tags, protected backups, and GitHub Support. A rewrite is not a substitute for credential rotation.

## Emergency offline root credential rotation

Changing `ROOT_OWNER_PASSWORD` in an environment file does not update the stored password hash on an existing installation. The standard image includes a local operator tool, not a public API or automatic startup migration.

1. Verify the protected backup, a separate restore test, the correct volume, and the actual root account. In an approved maintenance window, stop **only DarsChin** and confirm that all JSON writers are stopped:

```bash
docker compose -f compose.yaml -f compose.pilot-ssh.yaml --env-file deploy/.env.vps stop darschin
```

For a dedicated installation, omit `-f compose.pilot-ssh.yaml` from the maintenance commands.

2. Update both `ROOT_OWNER_PASSWORD` and `ROOT_OWNER_RECOVERY_KEY` privately. Keep the real root mobile and volume unchanged, and ensure `DARSCHYN_REQUIRE_EXISTING_DB=true`.
3. Run the read-only identity check without starting the server:

```bash
docker compose -f compose.yaml -f compose.pilot-ssh.yaml --env-file deploy/.env.vps \
  run --rm --no-deps --entrypoint node darschin scripts/rotate-root-credentials.cjs --check
```

4. Only after confirming that every writer is stopped and the operator has approved the change, apply the rotation. Use the explicit Boolean confirmation, never a secret in the command line:

```bash
docker compose -f compose.yaml -f compose.pilot-ssh.yaml --env-file deploy/.env.vps \
  run --rm --no-deps -e DARSCHYN_OFFLINE_MAINTENANCE_CONFIRMED=true \
  --entrypoint node darschin scripts/rotate-root-credentials.cjs --apply
```

5. The tool requires the unique reserved root, creates a private `0600` backup in the same volume, writes new bcrypt credential hashes atomically, and increments `sessionVersion`. Student records must not change. Protect the sensitive old backup under the applicable retention and recovery policy.
6. Restart only DarsChin. Verify new root sign-in, rejection of an old JWT, health, and persistence. Do not repeat the operation with unchanged credentials.

Another running writer can overwrite a successful rotation with older in-memory data; the tool cannot independently prove that every writer is stopped. This procedure only addresses root password/recovery credentials. Other account credentials, SMS/API keys, the JWT secret, backups, and Git history need separate action.

If restricting the whole hostname, verify the operator can still reach it and that proxy authentication does not interfere with the app's Bearer authorization header.

## Open historical security incident

An older repository revision tracked a JSON database containing non-demo account and authentication-related material. Its removal from the current tree did not clear old commits or pull request references, and did not revoke credentials. Service owners should rotate affected credentials and revoke sessions where appropriate.

Read [GitHub's sensitive-data removal guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository), [the owner checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md), and [the incident issue](https://github.com/mohammadrezamie/DarsChin/issues/4). This guide does not claim a rewrite, live credential rotation, or deployment has taken place.

## Licensing and related guides

Project-authored code uses the [MIT License](../LICENSE); third-party assets and dependencies may use separate licenses. Independent installations may not use the owner's private accounts, data, or servers, or misrepresent their affiliation. Setting `"private": true` in `package.json` prevents accidental npm publishing; it does not make the GitHub repository private or prevent cloning.

See [security and disclosure](../SECURITY.md), [the historical repository readiness review](PUBLIC_REPOSITORY_READINESS_20261101_FA.md), [local quality checks](QA_WITHOUT_ACTIONS_FA.md), and [the current publication policy](GITHUB_PUBLICATION_LANGUAGE.md).
