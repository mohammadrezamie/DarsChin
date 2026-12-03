# Collaborating on DarsChin through GitHub and Vercel

## Record owner decisions first

Record each owner request, plan, priority, defect, and change of direction in the DarsChin repository with its date and status in the [decision log](OWNER_DECISIONS_FA.md). Create a dedicated document for work that needs one and link it from the [documentation index](INDEX.md). [AGENTS.md](../AGENTS.md) governs this practice. Mark replaced decisions as superseded rather than erasing them. When reporting, distinguish a branch or pull request from changes actually merged to main.

## Branch roles

- `main` holds accepted code and is connected to Vercel production. Do not push directly under the team workflow.
- `develop` is the documented demonstration and review branch; test changes before adding them there.
- `feat/*`, `fix/*`, and `docs/*` are individual work branches. Open a PR for review and keep unfinished work in draft.

## Vercel and collaborator commits

In the documented Git integration, pushes to non-production branches normally create previews, while merging or pushing to main can update production. GitHub write access by itself does not guarantee deployment: in the private-repository workflow documented at the time, the commit author needed appropriate Vercel access and a linked Git identity, or deployment could be blocked.

On October 25, 2026 the connected Vercel team had one member with the Owner role. This is historical evidence. Verify current teammate access, plan, and deployment settings before relying on a teammate's commit to deploy; do not infer them from this record.

## Recorded integration workflow

The team guide originally documented feature reviews through `develop`, then a separate promotion PR and release decision for `main`. Confirm the intended base before branching; do not retarget an existing PR based on this historical pattern.

1. Update from the intended integration base.
2. Make one scoped change without touching real student data.
3. Run `bun run verify` and, for API work, `bun run smoke:api`; record the exact commit and results.
4. Identify whether the change is UI, backend, data, or academic policy.
5. Do not change university rules without recording approval in [the academic rules intake](ACADEMIC_RULES_INTAKE_FA.md).
6. Record browser/mobile checks, errors, and the preview link in the PR.
7. Merge only after review and the checks for the exact target. Distinguish the review merge from any release decision.

## Reporting a live or preview defect

Record the complete URL and commit, date, browser, viewport, non-identifying testing context, reproduction steps, expected and actual behavior, a redacted error message or screenshot, frequency, and severity. Use repository issues. Never publish passwords, cookies, JWTs, university files, or real personal information.
