# VAHEDCHI · واحدچی

<img src="public/vahedchi-icon.svg" alt="Approved VAHEDCHI calendar mark" width="72" />

**Persian-first academic planning for students and education teams.**

[Documentation](docs/START_HERE.md) · [Owner decisions](docs/OWNER_DECISIONS.md) · [Roadmap & active work](docs/maintenance/WORK_REGISTER.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

> **Development status:** VAHEDCHI is the approved identity of the ongoing DarsChin redesign. The existing repository, MIT license and deployed product remain unchanged until their respective approvals and verification. [Commercial redesign #506](https://github.com/mohammadrezamie/DarsChin/pull/506) is not a released design.

The proposed [license and repository migration](docs/VAHEDCHI_LICENSE_MIGRATION.md) remains under review; MIT and the existing repository are effective until approved. Follow the [product transformation inventory](docs/VAHEDCHI_PRODUCT_RESET.md), not historical design experiments. The approved logo and VACHI identity are locked; a green build is not visual acceptance.

## Product

| For students | For education teams |
| --- | --- |
| Review curricula and passed courses | Maintain curricula and academic structures |
| Evaluate eligible courses and preferences | Plan next-term offerings and review demand |
| Compare schedules and conflicts | Review authorized reports and requests |
| Prepare a manual registration queue | Manage scoped workflows and data quality |

VAHEDCHI does not submit official enrollment or guarantee an offering. Eligibility depends on verified curriculum and academic rules. Me'yar connectivity is not yet verified.

## Frontend demo

[Current student demo](https://dars-chin.vercel.app/demo/student) · [Sample planner](https://dars-chin.vercel.app/demo) · [Build a local static preview](docs/GITHUB_PAGES_PREVIEW_FA.md#local-build)

Hosted preview availability can vary. Demo information is synthetic. The hosted admin demo requires authorization; an isolated static build permits simulated admin tasks, not real server access.

The pilot uses synthetic undergraduate Electrical Engineering examples at Islamic Azad University's Science and Research Branch. The optional legacy EducationalYar browser extension is an intake tool; validated administrator review is required before publication, and live Me'yar connectivity is not established. GitHub Pages requires owner enablement and a successful manual preview workflow; see the [Pages guide](docs/GITHUB_PAGES_PREVIEW_FA.md). The hosted demo link does not establish that the current redesign is deployed.

## Local development

React · TypeScript · Vite · Node.js / Express · Bun · Vitest

```bash
bun install --frozen-lockfile
cp .env.example .env
# Configure private local credentials; never commit them.
bun run dev
```

Use Node.js 22 or later. Generate a fresh JWT secret locally (`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`), and configure independent SMS, recovery and CAPTCHA credentials. See [environment setup](docs/ENV_CONFIGURATION_FA.md).

```bash
bun run qa:full
bun run repo:check
```

Use synthetic data and locked dependencies. Full QA includes typecheck, regression tests, build and isolated API checks. Verify exact SHA before merge and again after landing.

## Repository layout

| Directory | Responsibility |
| --- | --- |
| `src/` | UI, student and management workflows, academic domain |
| `server/` | API, access control, security, persistence |
| `extension/` | Optional browser intake |
| `public/`, `assets/` | Public assets |
| `scripts/`, `tests/` | Build and QA |
| `.agents/skills/` | Mandatory development knowledge, not runtime assets |
| `docs/design/`, `docs/maintenance/` | Design guidance and repository stewardship |
| `docs/`, `deploy/` | Product, operations and authorized deployment |

[Detailed folder map](docs/maintenance/REPOSITORY_MAP.md) · [Root-file audit](docs/maintenance/ROOT_FILE_AUDIT.md) · [Documentation index](docs/INDEX.md)

[Publication policy](docs/GITHUB_PUBLICATION_LANGUAGE.md) · [Approved brand identity](docs/design/APPROVED_IDENTITY.md) · [Pilot guide](docs/PILOT_LAUNCH_FA.md)

## Contributing and language

Every contributor and agent must follow [AGENTS.md](AGENTS.md) and the [study protocol](docs/design/AGENT_STUDY_PROTOCOL.md). Read the [pinned learning library](docs/design/LEARNING_SOURCES.md), preserve the [approved brand identity](docs/design/APPROVED_IDENTITY.md), and follow the [design autonomy charter](docs/DESIGN_AUTONOMY_20261212.md). PRs must report the guidance applied, Graphify evidence, and exact-head QA. Test results are not visual approval. GitHub-facing documentation is English; product and fixtures are Persian-first.

## Trust and deployment boundaries

**Historical security incident:** affected files are absent from the current source tree; historical cleanup and credential rotation require owner and GitHub Support action. See [issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4). Do not reuse historical credentials or commit real student data, private imports, secrets, backups or generated archives.

The API enforces authorization and scope. Turnstile or local one-time server-generated challenges require live verification before real onboarding. The current JSON database is not suitable for multiple writing processes. Owner-only API mode does not hide public static pages. Read [deployment](docs/DEPLOYMENT.md), [self-hosting](docs/SELF_HOSTING_OPEN_SOURCE_FA.md), and [shared VPS rules](docs/VPS_SHARED_DOMAIN_FA.md). Separate authorization is required for server actions. A static preview is not a live API.

[MIT License](LICENSE) · [Contribution guide](CONTRIBUTING.md)
