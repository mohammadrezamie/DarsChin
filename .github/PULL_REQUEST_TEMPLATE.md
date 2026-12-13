## Security and privacy

- [ ] I read the [security charter](../docs/PERMANENT_SECURITY_POLICY_FA.md), [security policy](../SECURITY.md), and [GitHub publication policy](../docs/GITHUB_PUBLICATION_LANGUAGE.md).
- [ ] I reviewed public-history implications, hidden files, old code, and potential exposure of real user records or secrets.
- [ ] I checked server authorization, record ownership, cohort scope, and cross-user access.
- [ ] I reviewed rollback on failed writes, log and response redaction, synthetic fixtures, and dependency risks.
- [ ] For sensitive changes, negative HTTP, failed-write, and regression tests cover this exact SHA.
- [ ] The existing VPS, Takin services, credentials, and real data were not changed without separate authorization.

## Summary and scope

Explain the problem, user-visible behavior, scope, and relevant owner decision or issue in English.

- [ ] No academic rule changed without explicit owner approval.
- [ ] No private data, credentials, generated archive, or accidental binary is included.
- [ ] Relevant documentation and owner decisions are updated; new GitHub-facing prose is in English and the Persian application is unchanged unless explicitly in scope.

## Evidence for this exact commit

**Commit SHA:**

| Check | Command | Observed result |
| --- | --- | --- |
| Types | `bun run lint` | Not run |
| Tests | `bun run test` | Not run |
| Production build | `bun run build` | Not run |
| Full verification | `bun run verify` | Not run |
| API smoke | `bun run smoke:api` in isolation | Not run |

Record only observed results. If CI is unavailable, use an isolated environment with synthetic data. A code review or frontend preview does not verify the API.

## Risks, rollback, and remaining work

Describe effects on persistence, access, external services, and deployment. Specify rollback and unrun checks. Link explicit owner approval for any academic policy change; do not infer prerequisites, unit caps, or general education rules.

## Required study evidence

- [ ] Read AGENTS.md, owner decisions, security policy and docs/design/AGENT_STUDY_PROTOCOL.md.
- Relevant local SKILL.md paths and guide paths:
- Concrete lessons applied (file/line or design decision):
- Graphify indexed SHA, queries, limitations:
- Exact-head tests and actual browser artifacts (if UI):
- [ ] Identity locked; no unnecessary engineering controls, new unlicensed material, or duplicate work.
