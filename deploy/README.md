# Independent DarsChin deployment on Linux

This runbook and its example files **do not authorize any operation on the owner's existing VPS**. Preserve the current server and GitHub connection. For a VPS shared with Tekin, first read the [separate domain guide](../docs/VPS_SHARED_DOMAIN_FA.md), [staging and production isolation](STAGING_AND_PRODUCTION_FA.md), and [owner security checklist](../docs/OWNER_SECURITY_ACTION_CHECKLIST_FA.md).

## Architecture and limits

Run DarsChin as a separate Node.js service behind the **existing Nginx**, on its own loopback port. Do not start a second Caddy alongside Nginx without checking conflicts. Do not give the DarsChin service access to Tekin's database, secrets, source, or environment files.

- Direct systemd examples use production **3001** and staging **3002**. The separate Docker Compose container still listens on 3000 and its host mapping is independently configurable. Verify the actual host, free ports and existing proxy before any change.
- Use `HOST=127.0.0.1` in production. Do not expose Node on `0.0.0.0` without authorization.
- The JSON datastore supports one writer process. Keep persistent data outside releases and Git. Multiple replicas require a transactional datastore.
- Do not remove systemd `ReadWritePaths` restrictions blindly. Allow writes only to required locations.
- Require an encrypted backup and a verified restore before accepting real data.

## 1. Read-only server assessment

These commands are only for an environment the owner has authorized you to inspect. Do not run them on the existing VPS without that authorization.

```bash
free -h
df -h /
sudo ss -ltnp | grep -E ':(80|443|3000|3001|3002)\b' || true
systemctl --no-pager --type=service --state=running | grep -E 'nginx|mariadb|mysql|php.*fpm|darschyn' || true
node --version
npm --version
```

A past report recorded approximately two CPU cores and 2 GB of RAM on the shared VPS. Recheck current memory pressure and available storage. If capacity is insufficient, build and test on a separate machine and transfer the verified package. Do not disrupt Tekin by forcing a build on production.

## 2. Create an isolated account and directories only with approval

```bash
sudo adduser --system --group --home /opt/darschyn --no-create-home darschyn
sudo install -d -o root -g root -m 0755 /opt/darschyn
sudo install -d -o root -g root -m 0755 /opt/darschyn/releases
sudo install -d -o darschyn -g darschyn -m 0750 /var/lib/darschyn
sudo install -d -o root -g root -m 0750 /etc/darschyn
sudo install -d -o root -g root -m 0750 /var/backups/darschyn
```

Use `/opt/darschyn/releases/<commit-sha>` for each release. Point `/opt/darschyn/current` only at a verified version. The direct-systemd template explicitly uses `DARSCHYN_DATA_DIR=/var/lib/darschyn`, not a release-local data directory. No data symlink is required for a new direct-systemd installation; do not remove or migrate an existing installation's data links without a separate reviewed plan.

These examples assume a new, independent installation. If a service or directory already exists at these paths, coordinate before modifying it. Never run `demo:reset` or overwrite real data with samples in production.

## 3. Test and build the exact release

`bun.lock` is the authoritative lockfile, not the older `npm ci` instructions. In a clean environment at the agreed exact SHA:

```bash
bun install --frozen-lockfile
bun run verify
bun run smoke:api
bun run build
```

The TypeScript, Vitest, extension/web/server build, and API smoke gates must pass. Use a disposable database and synthetic accounts, not live student records. A generated extension ZIP at the repository root is not permission to commit it.

## 4. Keep configuration out of Git

Create `/etc/darschyn/darschyn.env` privately outside Git. These names are placeholders, not real values:

```dotenv
ROOT_OWNER_MOBILE=
ROOT_OWNER_PASSWORD=
ROOT_OWNER_RECOVERY_KEY=
JWT_SECRET=
# SMS and CAPTCHA settings are only needed when the relevant integrations are enabled.
NIAZPARDAZ_API_KEY=
NIAZPARDAZ_SENDER_NUMBER=
```

Use a random high-entropy `JWT_SECRET`, a strong root password, and a separate strong recovery key. Do not reuse potentially exposed credentials. Keep the actual file out of Git, PRs, public chats, and test output.

```bash
sudo chown root:darschyn /etc/darschyn/darschyn.env
sudo chmod 0640 /etc/darschyn/darschyn.env
```

Changing environment settings may not recreate an existing root account or update its stored password. For an existing account use the [approved offline recovery procedure](../docs/SELF_HOSTING_OPEN_SOURCE_FA.md). Never delete a database to force bootstrap.

## 5. Configure the systemd service

Check the service user, paths, `ExecStart`, and Node binary in `deploy/darschyn.service.example` before using it. `command -v node` returns the actual binary location. For an authorized new installation:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now darschyn
sudo systemctl --no-pager --full status darschyn
sudo journalctl -u darschyn -n 100 --no-pager
bun run deploy:gate --target production --sha "$FULL_SHA" --check --systemd --samples 5
sudo ss -ltnp | grep ':3001 '
```

Do not run these commands on the existing VPS until the owner approves a separate plan. Substitute the approved address and port. If the service or database is unhealthy, do not move on to public DNS.

## 6. Nginx, DNS, and HTTPS

1. Select the independent DarsChin hostname and DNS records. Leave Tekin's DNS unchanged.
2. Use `deploy/nginx-darschyn.conf.example` as the starting point for a separate virtual host. Set the actual hostname and loopback upstream.
3. Ensure coexistence with existing hosts. Do not change Tekin's catch-all behavior or certificates.
4. Validate and reload only with operational authorization:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

5. Configure HTTPS with the approved certificate tooling after connecting the hostname. Verify both the DarsChin and Tekin domains.

## 7. Backup and recovery

Back up `/var/lib/darschyn/darschyn-db.json` and imported files outside Git and the web root, with restricted access and a defined retention policy. A backup is not valid until an isolated restore has passed.

### Guard durable data at startup

The reviewed JSON implementation uses a uniquely named restricted temporary file and an atomic replacement. This does not replace a backup or a transactional datastore for multiple writers.

- On the first boot of a fresh installation, keep `DARSCHYN_REQUIRE_EXISTING_DB=false` until the persistent volume, database, and a restorable backup are verified.
- Once `DARSCHYN_DATA_DIR/darschyn-db.json` and permissions are confirmed, set `DARSCHYN_REQUIRE_EXISTING_DB=true` for that approved installation.
- After that, a missing volume or damaged database must stop the service safely, not silently create an empty or sample database.
- Never use `rm`, `mv`, truncation, or seeding to repair the real database. Restore from a tested backup.

See [the durable-data guard](../docs/DURABLE_DATABASE_GATE_FA.md).

## 8. Acceptance for a new installation

- [ ] The standalone `https://<domain>/` hostname serves only DarsChin.
- [ ] `https://<domain>/api/health` returns valid JSON, not HTML.
- [ ] Verify authorized root/admin/student access and test denied actions.
- [ ] A student's plan persists through a controlled restart.
- [ ] Unknown API routes return JSON 404.
- [ ] Verify authorized extension downloads and denial of extra files.
- [ ] Nginx routes the new hostname to the approved port; Tekin still works unchanged.
- [ ] Verify an independent backup and restore.
- [ ] Check live SMS, CAPTCHA, rate limiting, and access from Iran where applicable.
- [ ] Record the exact release SHA, rollback plan, and operational owner.

None of these operational steps was performed or verified by preparing this runbook. Separate owner approval, backups, and target inspection are required before operating on an existing environment.
