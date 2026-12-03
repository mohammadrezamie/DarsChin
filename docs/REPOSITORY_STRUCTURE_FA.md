# DarsChin repository structure and upkeep

The repository supports incremental development and isolated VPS installation without depending on Tekin. Changes land on `main` through review. Short-lived experimental branches can be removed after integration when appropriate.

## Authoritative directories

| Path | Responsibility |
| --- | --- |
| `src/components/`, `src/pages/` | Persian React interface, forms, mobile experience, and workspaces |
| `src/domain/` | Pure scheduling, surveys, curriculum, and recommendation logic |
| `src/demo/` | Synthetic browser data and API without real authentication or outbound messaging |
| `server/routes/` | Authentication, student and admin access, surveys, and messaging APIs |
| `server/auth/`, `server/security/`, `server/sms/` | Account protections, Turnstile, and the central Niazpardaz sender |
| `server/db/` | In-memory and JSON storage and migrations; university-scale relational storage is separate work |
| `extension/`, `mock-educational-system/` | Extension and Educationalyar simulator, separate from the core |
| `tests/` | Unit, integration, and regression tests |
| `scripts/` | Active install, build, and smoke commands; [retired scripts](../scripts/legacy/README.md) are not runnable tools |
| `deploy/`, `compose.yaml`, `Dockerfile` | VPS, proxy, TLS, private environment, and durable storage |
| `docs/` | Decisions, unverified rules, security, reports, and development plans |

## Recorded cleanup

- Twenty-two scattered `fix_*`, `test_*`, `update_*`, and other one-off scripts were initially moved to `scripts/legacy/` with their contents and history preserved. None were active in `package.json`; the archive was never a production runbook. See the later removal below.
- The recorded active commands were `bun run dev`, `bun run verify`, `bun run test`, `bun run lint`, `bun run build`, and `bun run smoke:api`. For the complete current set, use `package.json`.
- `src/components/AdminSmsCenter.tsx`, `src/components/GuestHumanCheck.tsx`, `server/sms/service.ts`, and `server/security/turnstile.ts` were separated by responsibility.
- A static check guards against reintroducing root-level `fix_*` and `test_*` scripts.

## Risks that require deliberate changes

- `data/darschyn-db.json` was previously tracked. Ignoring it does not remove history. Verify installations and move valid data to durable storage outside the checkout before changing tracking; a poorly configured deployment could delete live data otherwise. Never recommit real student data. Review migration and prior credential rotation separately.
- The root extension ZIP is a legacy download path. `scripts/package-extension.cjs` builds new artifacts. Verify build and download references before moving or removing the ZIP.
- Review old draft PRs separately. Never merge them in bulk without reviewing their diffs and running checks. Some important changes landed separately on main.
- Move from single-process storage to a transactional database with uniqueness guarantees before scaling surveys and permissions to the whole university.

## Checks for each change

1. Place work in the appropriate directory and avoid committing new secrets, runtime data, or unexpected ZIP artifacts.
2. Run `bun run repo:check` for layout, `bun run verify` for code, and the browser tests appropriate to the change.
3. VPS installation must use an exact SHA and its own DarsChin backup and rollback, separate from other systems.
4. Only documented patterns were read from Tekin. Do not write to that repository or reuse its secrets.

## Public source cleanup, November 1, 2026

The 22 obsolete executables were removed from `scripts/legacy/` because some contained hardcoded credentials or printed sensitive environment values. Supported tools remain in `scripts/` and `tests/`. `bun run repo:public-check` prevents executable files from returning to the retired directory. Its README is the only notice that remains.

Removing files from HEAD does not purge Git history, pull request refs, forks, or existing copies. Revoke or rotate credentials associated with the published files separately from history remediation.
