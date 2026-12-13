# Contributing to DarsChin

Read the [development guide](docs/DEVELOPMENT.md), [agent instructions](AGENTS.md), [owner decision log](docs/OWNER_DECISIONS_FA.md), [security charter](docs/PERMANENT_SECURITY_POLICY_FA.md), and [GitHub publication policy](docs/GITHUB_PUBLICATION_LANGUAGE.md) before changing the project.

Before any change, follow the [design autonomy charter](docs/DESIGN_AUTONOMY_20261212.md), [mandatory agent study protocol](docs/design/AGENT_STUDY_PROTOCOL.md), [skill toolkit](docs/design/AGENT_SKILLS_TOOLKIT.md), [web product design handbook](docs/design/WEB_PRODUCT_DESIGN_HANDBOOK.md), and [repository map](docs/maintenance/REPOSITORY_MAP.md). Every PR must record relevant local skill paths, concrete applied lessons and exact-head evidence. The read-only study-evidence workflow checks required declarations; reviewers must verify actual application. Do not create overlapping PRs or copy unlicensed material.

Record each new owner request, priority change, defect, or decision in the decision log with a date, actual status, and a relevant issue or PR link. Do not erase superseded decisions or treat a review branch as merged. Quality, privacy, and testability take precedence over merge speed.

1. Check `main` and open PRs for overlap. Use a short-lived review branch for meaningful work.
2. Describe the scope, user-visible behavior, risks, and rollback in English using the [PR template](.github/PULL_REQUEST_TEMPLATE.md).
3. Run `bun run qa:full` with the locked dependencies and isolated synthetic data. Report exact-SHA evidence and any unrun checks. A frontend preview does not verify the API.
4. Never commit completed environment files, real records, private imports, credentials, OTPs, keys, backups, generated archives, or sensitive logs.
5. For security, data, and authentication changes, include negative authorization tests and checks for failed writes where applicable. Verify the resulting `main` commit after merge.

## Academic policy

Obtain explicit owner approval before changing eligibility, prerequisites, co-requisites, retake or final-semester exceptions, unit caps, GPA calculations, or the meaning of curriculum and track rules. Do not infer rules for Islamic Azad University general education courses for non-medical continuous undergraduate programs before the owner confirms the required details, exceptions, and curriculum.

## Security and privacy

Review server authorization, record ownership, cohort scope, storage errors, log redaction, and hostile inputs. Separate authorization is required for server actions, other repositories, private data, and the owner's operating settings. The historical [security incident](https://github.com/mohammadrezamie/DarsChin/issues/4) remains open until the owner-side actions are verified.

## Language

New GitHub-facing text is English. The app, UI help, and Persian fixtures stay Persian. Preserve technical identifiers, executable commands, paths, historical source text, and the legal `LICENSE`.


The [study-evidence workflow](.github/workflows/agent-study-evidence.yml) validates required declarations. Reviewers must verify that the agent applied the relevant guidance and that the cited QA evidence is real.
