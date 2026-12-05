# DarsChin pilot and single-server setup

**Initial proposed pilot:** Undergraduate Electrical Engineering at Islamic Azad University's Science and Research Branch. The data model separates campus, degree, major, entry cohort, and term so later inclusion of another cohort or institution can be verified independently.

**Evidence boundary:** The demo and internal tests do not verify an approved curriculum, instructor identity, capacity, academic regulations, or institutional affiliation. Obtain and validate official source materials before accepting real students. To assess current release readiness, use [the documentation guide](START_HERE.md) and exact-SHA evidence.

## Demo routes

| Route | Purpose |
| --- | --- |
| `/demo/student` | Synthetic student workspace: plan, transcript, recommendations, support, and import examples |
| `/demo/admin` | Synthetic administrator workspace: sample records, search, and import review. Production-style builds require an authorized administrator session. |
| `/demo` | Simple planner and timetable collision examples |
| `/login` | Real server-backed login, with separate links to the demo |

The demo's records stay synthetic in the current browser's `localStorage`. The real application checks the session before allowing its hosted admin demo; the [isolated static build](GITHUB_PAGES_PREVIEW_FA.md#local-build) can simulate administrator tools without any server account, token, SMS, or live API calls. Resetting the demo clears its local state. Demo roles have no server privileges. Unimplemented operations must fail explicitly; do not treat demo responses as evidence of live authentication, policy enforcement, or Educationalyar access.

Test RTL navigation at mobile and desktop widths, including the right-side drawer and light, system, and dark modes. Verify that classes with missing or out-of-range times remain flagged below the weekly grid, which covers all seven days from 07:00 to 20:00.

### Reporting demo findings

Use the demo bug report control to record steps, expected behavior, actual behavior, and severity. Copy or save the UTF-8 output locally for a later GitHub issue; the demo control does not submit it to a server. Never include a student's identifying information or a token.

**Historical note, October 25, 2026:** Vercel returned HTTP 402 with `api-deployments-free-per-day` and the last observed READY deployment was older than `main`. GitHub Actions also failed without allocating a runner. Those observations do not describe later commits; verify both deployment and test results for the current SHA.

### Synthetic demand survey acceptance

In the demo admin workspace, create a demand survey for a specific curriculum and optional track. Verify the course list is scoped to the curriculum and that a threshold never creates a section automatically. In the demo student workspace, verify these synthetic cases:

| Demo profile | Expected survey scope |
| --- | --- |
| 1402 cohort | Only the 1402 survey and its four sample courses |
| 1403 cohort, no official track selected | Only the shared 1403 survey and its six sample courses |
| 1403 cohort, Power track | Shared and Power surveys, not Control |
| 1403 cohort, Control track | Shared and Control surveys, not Power |

Assignments here are intentionally fictional. The server validates that each survey has one entry cohort, one curriculum, and at most one track. The profile switcher in this exercise is demo-only.

### Curriculum and role isolation

Use the synthetic root workspace at `/demo/admin?tab=users` to assign a sample department manager to a single campus, degree, and major. A real user with that role and a valid scope has survey and report access, not global administration.

In a sample draft curriculum, give one course both a shared and a track-specific assignment. An ambiguous removal must be rejected; removing the track-specific assignment must leave the shared assignment. A curriculum or course with recorded demand history must not be deleted; for real curricula, evaluate a new version or archival instead.

On the authenticated server, `GET /api/student/profile` resolves a curriculum only when the university, campus, degree, major, and entry cohort match. A missing match gives `curriculum: null`, not a default curriculum. Relevant tests include `tests/curriculum-demand-integrity.test.ts`, `tests/demo-track-chart-editing.test.ts`, and `tests/admin-navigation.test.tsx`. Record fresh exact-commit execution before a real pilot.

## Authorized single-server deployment

Use the [deployment and rollback guide](DEPLOYMENT.md) before running any commands. A dedicated Linux host needs Docker Engine and Compose, DNS pointing to the host, TLS access to ports 80 and 443, secured credentials, a restricted firewall, and independent backups.

The Caddy example below is for a dedicated or empty server. If another application already uses Nginx on ports 80 and 443, use the [shared-host guide](VPS_SHARED_DOMAIN_FA.md) and expose only the DarsChin app on a separate local port behind the existing proxy. Review [SMS and CAPTCHA constraints](TAKIN_REFERENCE_SMS_CAPTCHA_FA.md) before enabling public forms.

```bash
git clone https://github.com/mohammadrezamie/DarsChin.git
cd DarsChin
cp deploy/.env.vps.example deploy/.env.vps
chmod 600 deploy/.env.vps
# Edit the private file locally; set the domain, email, JWT, and root credentials.
# Generate JWT_SECRET and the recovery key separately with: openssl rand -hex 32
sed -i "s/^DARSCHYN_RELEASE_SHA=.*/DARSCHYN_RELEASE_SHA=$(git rev-parse HEAD)/" deploy/.env.vps
docker compose --env-file deploy/.env.vps config -q
docker compose --env-file deploy/.env.vps up -d --build
docker compose --env-file deploy/.env.vps ps
curl -fsS https://YOUR_DOMAIN/api/health
# Compare the returned releaseSha with: git rev-parse HEAD
```

- The Docker build uses the committed Bun lock and runs the web and API bundle on Node. The dedicated-host example uses Caddy for HTTPS and does not directly publish the Node port.
- The named `darschin-data` volume backs `DARSCHYN_DATA_DIR=/app/data` across container updates. Keep the environment file and backups private.
- Production blocks `/api/admin/reset-seed` even for root. Backup download requires a separate permission and its response is not cached.
- Check both health and the exact installed `releaseSha`; a working older installation is not evidence that the new build deployed.
- On a fresh production installation, only the configured root is created; fixed-password demo accounts are not seeded. Known legacy seed accounts are removed during migration while existing review decisions are retained. The app refuses to overwrite a corrupted production database with seed data.
- Run `bun run verify` and `bun run smoke:api` in isolation on the exact commit before promotion. Smoke covers health, synthetic sign-in, demo routes, protected demand access, production reset protection, and sync persistence across restart.
- Do not expose real login until DNS and TLS are working. Example configuration in Git is not evidence that it has been exercised on an authorized VPS.

### No domain yet: SSH-only validation

Keep the public proxy stopped. With the local environment file prepared, start only the loopback-bound app:

```bash
docker compose -f compose.yaml -f compose.pilot-ssh.yaml --env-file deploy/.env.vps config -q
docker compose -f compose.yaml -f compose.pilot-ssh.yaml --env-file deploy/.env.vps up -d --build darschin
docker compose -f compose.yaml -f compose.pilot-ssh.yaml --env-file deploy/.env.vps ps darschin
curl -fsS http://127.0.0.1:3000/api/health
```

From your own laptop, open a tunnel without sharing credentials:

```bash
ssh -L 3000:127.0.0.1:3000 USER@VPS_IP
```

Open `http://localhost:3000/demo/student` on that laptop. To check `http://localhost:3000/demo/admin`, first sign in with an authorized test administrator on that installation. The app remains loopback-only on the host. Once the domain and TLS are ready, switch to the intended HTTPS deployment using the authorized rollout plan and recreate the app service as needed. Do not send real credentials over public HTTP.

## Pilot acceptance

1. On a real phone and desktop, open the landing page and all three demo paths. Check the right-side drawer, panel search, and each theme.
2. Select synthetic student courses, inspect collision warnings, and confirm the demo state survives a refresh.
3. In the simulated admin workspace, edit sample records and approve or reject a sample match without publishing an institutional offering.
4. Check the 07:00–20:00 timetable, including unknown times and classes outside that range.
5. Record browser, typecheck, and build evidence for the source SHA, and independently exercise the staged API on the authorized host.
6. Verify backup, restore, department-manager permissions, and privacy before accepting real student data. Treat eligibility and recommendations as synthetic until the pilot's official curriculum and rules are verified.

## Expansion sequence

1. Test the synthetic Electrical Engineering experience and collect usability issues.
2. Verify curriculum and rule documents for the pilot, an authorized offering source, and real role assignments.
3. Adopt transactional storage, versioned rules, tested migration and restore, audit logs, and campus/major access controls.
4. Add campuses, majors, or degrees separately with their own data contracts and tests. Do not generalize rules from one campus.

The current JSON store is for a single writing Node process. Do not run multiple writers or servers against it. A browser-only Vercel deployment does not provide a durable API.
