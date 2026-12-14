# Mandatory agent study protocol

Read before doing any work, not after implementation. This policy applies to human contributors, coding agents, review agents, and automated assistants.

## Required for every contribution

1. Read AGENTS.md, the [design autonomy charter](../DESIGN_AUTONOMY_20261212.md), the [current owner decision ledger](../OWNER_DECISIONS.md), SECURITY.md, the permanent security policy, repository map, active work register, and the approved identity.
2. Read this protocol, the [skill toolkit](AGENT_SKILLS_TOOLKIT.md), the [learning-source register](LEARNING_SOURCES.md), and relevant sections of the [web product design handbook](WEB_PRODUCT_DESIGN_HANDBOOK.md).
3. Use Graphify before editing. Compare its indexed SHA to current main, inspect relevant files, dependencies, impact, and linked tests. Confirm graph results against exact source.
4. Before any development, study **every installed skill entrypoint** in [.agents/skill-catalog.json](../../.agents/skill-catalog.json). Read detailed references relevant to the task, then apply their lessons and explain non-applicable skills by category. Record every exact path, catalog version, concrete evidence, Graphify and exact-head tests. Do not claim a skill was used merely because it exists or install competing engines to satisfy a checklist.
5. Keep changes coherent and reviewable. Write regression tests alongside implementation, then run one coordinated quality batch after the work is complete.
6. No merge before required exact-head gates and human review. No production deployment or academic policy change without separate authorization.

## Sustained execution rule

Apply OWN-CONTINUATION-TRANSFORMATION-20261213 from the [canonical owner ledger](../OWNER_DECISIONS.md) to each continuation. Do not equate a single isolated edit or a passing test with milestone completion. Continue independent safe work while gates run, record the real state and preserve the exact-head review boundary. Study and apply the relevant skills before each distinct scope; no retrospective claim of compliance.

## Mandatory baseline skills

| Skill | Required for |
|---|---|
| [Quality Engineering](../../.agents/skills/vahedchi-quality-engineering/SKILL.md) | Every contribution |
| [Secure Engineering](../../.agents/skills/vahedchi-secure-engineering/SKILL.md) | Every contribution |
| [DarsChin Quality Gate](../../.agents/skills/darschin-quality-gate/SKILL.md) | Every contribution and merge decision |
| [DarsChin Security Review](../../.agents/skills/darschin-security-review/SKILL.md) | Every contribution; especially auth, data, CI, and dependencies |

## Additional skills for every UI change

| Skill | Why it is required |
|---|---|
| [Frontend Design](../../.agents/skills/frontend-design/SKILL.md) | Visual hierarchy and original, purposeful design |
| [VAHEDCHI Product Design](../../.agents/skills/vahedchi-product-design/SKILL.md) | Role-specific task journeys and product decisions |
| [Modern Web Guidance](../../.agents/skills/vahedchi-modern-web/SKILL.md) | Current native web platform capabilities |
| [Web Interface Audit](../../.agents/skills/vahedchi-web-interface-audit/SKILL.md) | Interaction, content, consistency, and accessibility audit |
| [Visual QA](../../.agents/skills/vahedchi-visual-qa/SKILL.md) | Actual rendered browser evidence |
| [DarsChin Visual Design](../../.agents/skills/darschin-visual-design/SKILL.md) | Approved identity and product-specific visual rules |
| [Mobile and Accessibility](../../.agents/skills/darschin-mobile-accessibility/SKILL.md) | Persian RTL, responsive and inclusive interaction |
| [Browser QA](../../.agents/skills/darschin-browser-qa/SKILL.md) | Complete real-user journeys across browsers and viewports |
| [International Typography](../../.agents/skills/international-typography/SKILL.md) | Persian and mixed-script text; required for any Persian-facing UI |

Font files, font-loading, or font-metric changes also require [Font Loading and Performance](../../.agents/skills/font-loading-and-performance/SKILL.md).

## PR evidence and enforcement

The PR template requires checked declarations, exact relevant skill paths, concrete lessons and where they were applied, Graphify indexed SHA and findings, exact-head test evidence, and actual browser evidence or explicit blocked/skipped reasons.

The read-only GitHub Action runs both stages on the ordinary pull_request event. The first stage checks baseline declarations without a token or checkout. The second stage uses a read-only pull-requests token to inspect changed file paths and compare them with declared skills. Neither stage checks out or executes contributor code, and neither uses the privileged pull_request_target event.

These checks prove only that declarations are present, not that an agent understood or applied the material. Human review must verify the content. Repository administrators must mark the relevant status checks as required in branch protection/rulesets before they can block every merge.

## Research and licensing rules

Prefer current primary sources and pinned revisions. Read licenses before copying; retain attribution and license files. Link to material that cannot be redistributed. Never execute upstream skill installers or scripts without separate review. Skills are instruction files, not permission to install packages, change infrastructure, or access private data.


## Cross-project complementary skills

For major visual redesign read art-direction and design-debt; for a mascot or WebGL change read character-craft and performance-review; for timetable/dashboard/management visualization read data-presentation; for public discovery changes read discovery-quality. Use exact local skill paths listed in the [toolkit](AGENT_SKILLS_TOOLKIT.md). Preserve all baseline requirements. No external repository write or inherited permissions.

## Full-catalog declaration and release restraint

The full catalog preflight is mandatory for every development agent. The PR declaration must identify the catalog version, all entrypoint paths, task-specific application and non-applicable categories. The read-only study gate rejects missing entries and the quality suite checks inventory drift. Required-check settings and human review still determine merge enforcement; no software can prove genuine comprehension. See [skill expansion](VAHEDCHI_SKILL_EXCELLENCE_20261214.md). Do not use Vercel for iterative QA or automatic Git previews; use existing isolated browser artifacts and stable owner-authorized manual milestones only.

Run `bun run skills:study` before changes, read the emitted entrypoints and consult applicable references. The offline `bun run skills:check` step validates all catalog paths and frontmatter; it does not execute content or prove comprehension. The read-only study workflow binds the declaration to the actual PR head SHA. A prior green declaration is invalid when a new commit changes the head.
