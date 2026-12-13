# VAHEDCHI · واحدچی

**Persian-first academic planning for students and education teams.**

[Documentation](docs/START_HERE.md) · [Roadmap & active work](docs/maintenance/WORK_REGISTER.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

> **Development status:** VAHEDCHI is the approved identity of the ongoing DarsChin redesign. The existing repository, MIT license and deployed product remain unchanged until their respective approvals and verification. [Commercial redesign #506](https://github.com/mohammadrezamie/DarsChin/pull/506) is not a released design.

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

[Detailed folder map](docs/maintenance/REPOSITORY_MAP.md) · [Documentation index](docs/INDEX.md)

## Contributing and language

Every contributor and agent must follow [AGENTS.md](AGENTS.md) and the [study protocol](docs/design/AGENT_STUDY_PROTOCOL.md). Read the [pinned learning library](docs/design/LEARNING_SOURCES.md), preserve [approved brand identity](docs/design/APPROVED_IDENTITY.md), and report applied guidance and real visual/task evidence. Test results are not visual approval. GitHub-facing documentation is English; product and fixtures are Persian-first.

## Trust and deployment boundaries

**Historical security incident:** affected files are absent from the current source tree; historical cleanup and credential rotation require owner and GitHub Support action. See [issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4). Do not reuse historical credentials or commit real student data, private imports, secrets, backups or generated archives.

The API enforces authorization and scope. Turnstile or local one-time server-generated challenges require live verification before real onboarding. The current JSON database is not suitable for multiple writing processes. Owner-only API mode does not hide public static pages. Read [deployment](docs/DEPLOYMENT.md), [self-hosting](docs/SELF_HOSTING_OPEN_SOURCE_FA.md), and [shared VPS rules](docs/VPS_SHARED_DOMAIN_FA.md). Separate authorization is required for server actions. A static preview is not a live API.

[MIT License](LICENSE) · [Contribution guide](CONTRIBUTING.md)


## Mandatory agent learning

Every contributor and agent must follow [AGENTS.md](AGENTS.md), the [mandatory study protocol](docs/design/AGENT_STUDY_PROTOCOL.md), the [local skill toolkit](docs/design/AGENT_SKILLS_TOOLKIT.md), and the [web product design handbook](docs/design/WEB_PRODUCT_DESIGN_HANDBOOK.md). The pinned learning library includes licensed frontend, responsive CSS, accessibility, RTL typography, browser QA, security, and quality-engineering references. Relevant skills and concrete evidence are required in every PR.


The current [design autonomy charter](docs/DESIGN_AUTONOMY_20261212.md) delegates visual and frontend decisions while the [approved VAHEDCHI identity](docs/design/APPROVED_IDENTITY.md) remains fixed.
