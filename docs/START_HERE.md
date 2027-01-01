# DarsChin documentation

Use this English guide for current repository navigation. The [historical document index](INDEX.md), dated reports, and [owner decision log](OWNER_DECISIONS_FA.md) remain available at their existing paths. A successful old test or preview does not qualify a newer commit.

## VahedChi consolidation

[DarsChin #577](https://github.com/mohammadrezamie/DarsChin/issues/577) is the authoritative integration routing and evidence record. The full DarsChin product is the intended canonical repository; the independent [department-manager Scheduler](https://github.com/mohammadrezamie/university-course-scheduler) remains the original source and runtime until reviewed parity. Start with its [transition contract](https://github.com/mohammadrezamie/university-course-scheduler/blob/main/docs/VAHEDCHI_V1_TRANSITION.md). The proposed `modules/department-scheduler/` layout is private candidate evidence only. [Security incident #4](https://github.com/mohammadrezamie/DarsChin/issues/4) blocks sensitive-history publication; no history rewrite, production cutover or archive follows merely from a local build.

## Try DarsChin

- [Open the public frontend](https://dars-chin.vercel.app/) for the student demo or sample planner, not real account login. See [public auth origin readiness](PUBLIC_AUTH_ORIGIN_READINESS.md). The hosted administrator demo requires an authorized admin session; use the [isolated static build](GITHUB_PAGES_PREVIEW_FA.md#local-build) for a synthetic, account-free admin walkthrough.
- [Read the pilot scope and test plan](PILOT_LAUNCH_FA.md). Demo records and eligibility outcomes are synthetic, and manual registration guidance is not enrollment.
- [Build the isolated GitHub Pages demo](GITHUB_PAGES_PREVIEW_FA.md) when you need a frontend preview without a real API.

## Work on the repository

| Goal | Start here |
| --- | --- |
| Run locally | [Local setup](../README.md#local-development) and [environment configuration](ENV_CONFIGURATION_FA.md) |
| Contribute | [Contribution rules](../CONTRIBUTING.md), [development guide](DEVELOPMENT.md), [PR template](../.github/PULL_REQUEST_TEMPLATE.md), and [publication language](GITHUB_PUBLICATION_LANGUAGE.md) |
| Understand the code | [Architecture](ARCHITECTURE.md), [repository layout](REPOSITORY_STRUCTURE_FA.md), and [historical design decisions](MODERN_ARCHITECTURE_TNA_INSPIRED_FA.md) |
| Verify a change | [Local QA without Actions](QA_WITHOUT_ACTIONS_FA.md) and [repository maintenance](REPOSITORY_MAINTENANCE.md) |
| Deploy an authorized installation | [Deployment and rollback](DEPLOYMENT.md), [self-hosting context](SELF_HOSTING_OPEN_SOURCE_FA.md), and [security policy](../SECURITY.md) |

## Find the relevant product contract

The [product guide](PRODUCT_GUIDE_FA.md) explains what the demo can prove and where to find the application code.

| Area | Reference |
| --- | --- |
| Student plan and manual registration | [Guided journey](STUDENT_GUIDED_JOURNEY_REQUIREMENTS_FA.md), [cohort scope and persistence](STUDENT_PLAN_COHORT_AND_ATOMICITY_20261101_FA.md), and [manual registration](REGISTRATION_QUEUE_UX_FA.md) |
| Academic rules and chart data | [Rule intake](ACADEMIC_RULES_INTAKE_FA.md) and [curriculum source and import constraints](MINISTRY_CURRICULUM_SOURCE_AND_IMPORT_FA.md) |
| Department admin and demand surveys | [Admin workspace](ADMIN_MAJOR_WORKSPACE_FA.md), [dependency design archive](ADMIN_GRAPH_MOBILE_PRODUCT_REDESIGN_FA.md), [cohort planning](ADMIN_COHORT_PATTERN_PLANNER_FA.md), and [course demand](FEATURE_COURSE_DEMAND.md) |
| Ingestion and historical integrations | [Extension install and export](../extension/README.md), [sync architecture](ARCHITECTURE.md), [Educationalyar import review](EDUCATIONALYAR_IMPORT_REVIEW_FA.md), and [Me’yar readiness issue](https://github.com/mohammadrezamie/DarsChin/issues/159). Legacy extension work does not verify a live Me’yar connection. |

## Tell current evidence from history

Start with the [project evidence checklist](PROJECT_STATUS.md#check-current-evidence) and [changelog](CHANGELOG.md). Check [open issues](https://github.com/mohammadrezamie/DarsChin/issues), [pull requests](https://github.com/mohammadrezamie/DarsChin/pulls), and [Actions](https://github.com/mohammadrezamie/DarsChin/actions) for live status. Use [the stable-release tracking issue](https://github.com/mohammadrezamie/DarsChin/issues/150) for release gates, not as evidence that a stable release is available. Link exact commits when reporting test, build, or deployment evidence. Frontend availability does not verify the production API, real integrations, or institutional data. The [October demo UX record](UX_LIVE_DEMO_FEEDBACK_FA.md) separates historical feedback, source review, and browser validation.
