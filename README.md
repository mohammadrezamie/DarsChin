# DarsChin

DarsChin is a Persian-first Iranian course-planning app, released under the [MIT License](LICENSE). The source is public; accounts, student data, credentials, backups, and every installation's server remain private. See the [self-hosting guide](docs/SELF_HOSTING_OPEN_SOURCE_FA.md).

[Try the student demo](https://dars-chin.vercel.app/demo/student) · [Browse documentation](docs/START_HERE.md) · [Contribute](CONTRIBUTING.md)

**Security notice:** Older Git history and some pull request references contained sensitive material. The affected files are no longer in the current tree. Historical cleanup and any necessary credential rotation still require action from the owner and GitHub Support. Do not reuse old credentials. See [the open security incident](https://github.com/mohammadrezamie/DarsChin/issues/4).

**VahedChi transition:** [DarsChin #577](https://github.com/mohammadrezamie/DarsChin/issues/577) tracks the intended unified VahedChi product. DarsChin is the intended canonical full product; the [University Course Scheduler](https://github.com/mohammadrezamie/university-course-scheduler) remains the independently maintained department-manager module until reviewed parity and publication clearance. This is a staged consolidation plan, not a completed migration, release, or production switch. Start with the [documentation guide](docs/START_HERE.md#vahedchi-consolidation).

## What DarsChin does

Students can find their curriculum, review passed courses and requirements, rank courses and sections, build a weekly schedule, and prepare a manual registration queue. Authorized administrators can maintain curricula and run course-demand surveys. **DarsChin does not submit official course registrations or guarantee that requested courses will be offered.**

The frontend uses React, TypeScript, and Vite. The API uses Node.js and Express; tests use Vitest. The optional browser extension is an intake tool, not a dependency of the academic rules engine. Its legacy Educationalyar workflow is not evidence of live Me'yar support. Intake must use authorized sources, and submitted data is subject to validation and administrator review before it becomes an official offering.

## Frontend demo

The [frontend demo](https://dars-chin.vercel.app) depends on preview availability. It is not a real authentication origin; use synthetic student data only. The dedicated frontend-only build is described in [public authentication readiness](docs/PUBLIC_AUTH_ORIGIN_READINESS.md). The initial prototype uses synthetic examples for undergraduate Electrical Engineering at Islamic Azad University's Science and Research Branch. Demo records, accounts, instructors, seat counts, and eligibility results are not official.

- [Sample planner](https://dars-chin.vercel.app/demo): try an interactive course plan.
- [Student workspace](https://dars-chin.vercel.app/demo/student): work with synthetic data.

The hosted administrator demo requires an authorized administrator session. To explore simulated administrator tools without a server account, use the [isolated static preview build](docs/GITHUB_PAGES_PREVIEW_FA.md#local-build). The simulated workspace grants no server privileges.

The demo illustrates the right-to-left interface, the weekly timetable, missing or out-of-range class times, and light, dark, and system themes. See the [pilot guide](docs/PILOT_LAUNCH_FA.md). A successful frontend preview does not demonstrate a working or tested Express API.

## Local development

Use Node.js 22 or later and [Bun](https://bun.sh). Install from the committed `bun.lock`:

```bash
bun install --frozen-lockfile
cp .env.example .env
# Put a fresh JWT secret into the private local .env file.
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
bun run dev
```

Keep these values out of Git, issues, and public messages. Configure separate owner, recovery, SMS, and CAPTCHA credentials for each installation. Never use test keys in production.

```bash
bun run qa:full
bun run repo:check
```

`qa:full` runs the documentation and public-source checks, frozen installation, TypeScript, Vitest, production build, and the isolated API smoke test. The build produces web, extension, and server artifacts. Tests use synthetic data and throwaway credentials. See [development and QA](docs/DEVELOPMENT.md).

## Repository layout

| Path | Purpose |
| --- | --- |
| `src/` | Application UI and academic domain logic |
| `server/` | API, authentication, security, validation, and persistence |
| `extension/` | Optional browser intake extension and public asset allowlist |
| `public/` and `assets/` | Public assets |
| `scripts/` and `tests/` | Build and QA tooling and regression tests |
| `docs/` | Documentation and historical decisions |
| `deploy/` | Deployment examples, not evidence of a live deployment |

## Trust and deployment boundaries

Demand surveys are not enrollment. Section selection and conflicts are checked by the server, within the student's campus, cohort, and curriculum scope. Turnstile, where configured, must be verified server-side; otherwise the application uses a one-time server-generated SVG challenge. A client-side checkbox alone is not protection. Verify challenge delivery and SMS behavior in an authorized staging environment before onboarding students.

The `DARSCHYN_ACCESS_MODE=owner_only` option can restrict an installation's API but does not hide static pages or the public demo. The current JSON database is not suitable for multiple writing processes. Follow the [deployment and rollback guide](docs/DEPLOYMENT.md), [shared VPS rules](docs/VPS_SHARED_DOMAIN_FA.md), and [security policy](SECURITY.md). Do not change an existing shared server or start a second reverse proxy without separate authorization. A frontend-only GitHub Pages preview is available only after the owner enables it and its manual workflow succeeds; see the [Pages preview guide](docs/GITHUB_PAGES_PREVIEW_FA.md).

Do not commit real student information, completed environment files, private imports, credentials, backups, logs, or generated archives. Test the exact PR commit and verify the resulting `main` commit after merge. Report what actually ran and what remains unverified.

## Contributing and language

The application and its help content remain Persian-first and right-to-left. Write new GitHub documentation, issues, pull request descriptions, and development records in English. Preserve Persian UI strings, test fixtures, and historical source material. See the [publication policy](docs/GITHUB_PUBLICATION_LANGUAGE.md), [contribution guide](CONTRIBUTING.md), [documentation guide](docs/START_HERE.md), and [owner decision log](docs/OWNER_DECISIONS_FA.md).
