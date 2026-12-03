# DarsChin product guide

DarsChin is a Persian-first academic planning assistant. It helps students understand course requirements, compare sections, and prepare a weekly plan and manual registration queue. It is not an official registration service, an official university record, or a replacement for the university portal. The public demo uses synthetic data.

## Users and entry points

- Visitors can explore the landing page and demo or open the separate sign-in and registration screens.
- Students use their profile and course history to review offerings and eligibility reasons, set priorities, plan schedules, and request support.
- Authorized administrators manage scoped university, campus, major, curriculum, course, term, offering, reporting, and account data.
- Scoped department staff use course-demand surveys for planning only. Demand does not reserve seats, create sections automatically, or register students. See the [course-demand contract](FEATURE_COURSE_DEMAND.md).

The website is the product. The optional browser extension is one authorized data-intake route, not part of the academic eligibility engine. Legacy Educationalyar intake does not establish a current integration with Me’yar.

## What the frontend demo can prove

| Area | Evidence to look for |
| --- | --- |
| Landing page and sample planner | The [demo routes](../README.md#frontend-demo) can demonstrate sample data, collision UI, and browser-local persistence. |
| Sign-in, registration, and recovery | Inspect the React and Express paths and run isolated server tests. A frontend preview does not verify a live login or SMS provider. |
| Student advising and planning | Test with a synthetic academic profile and authenticated API; do not present the result as an official university decision. |
| Administration, surveys, and imports | Verify scoped permissions, data, and persistence on an authorized environment. Do not infer availability from a visible menu. |
| Official regulations and institutional sources | Require documented sources and approval through [academic rules intake](ACADEMIC_RULES_INTAKE_FA.md). |

The earlier product report listed demand surveys as design work and many backend paths as unverified. That is historical, not a current feature status. Consult the exact SHA, [the status and evidence record](PROJECT_STATUS.md), and current pull requests.

## Product boundaries

1. Keep eligibility logic independently testable and separate from the UI and extension.
2. Check source and approval status before changing academic rules, including prerequisites, corequisites, and exceptions.
3. Incomplete or invalid sync data must not disable or corrupt existing offerings.
4. Show reasons and data limitations instead of presenting recommendations as official approval.
5. Enforce authorization and private-data boundaries on the server.
6. Keep public demos separate from real accounts and identifying data.

## Implementation map

- Public pages and sections: `src/pages/`, `src/pages/landing-sections/`.
- Dashboard and planning UI: `src/components/`; domain logic: `src/domain/`.
- API client: `src/utils/api.ts`; server routes and authentication: `server/routes/`, `server/middleware/`.
- Store: `server/db/database.ts`. The local JSON backend is not suitable for multiple writers or multiple app instances.
- Intake: `server/sync/` and `extension/`; tests: `tests/`.
- Related reading: [architecture](ARCHITECTURE.md), [owner scope and requirements](MASTER_PROMPT.md), and [historical Vercel plan](VERCEL_FULLSTACK_PLAN_FA.md).

## Development and RTL contract

Use the current [contribution guide](../CONTRIBUTING.md) and [GitHub publication policy](GITHUB_PUBLICATION_LANGUAGE.md). Document the user path, actual test evidence, any academic effect, and unverified assumptions in a reviewed PR. An October 25, 2026 note described direct changes to `main` for small tasks and cleanup of finished branches. That historical workflow does not override current branch and review requirements.

The interface stays Persian and RTL. Mobile navigation opens from the right, with the menu button on the right. Theme controls offer light, system, and dark modes, use a compact mobile variant, and preserve the preference through `ThemeContext`. Drawers must close via Escape and a visible button. Admin navigation has a separate right-side mobile drawer and a desktop navigation bar; visibility is not a substitute for server authorization. The historical RTL test is `tests/rtl-mobile-navigation.test.ts`; its presence is not a record of browser or CI execution.

## Historical intake note: October 25, 2026

- `POST /api/imports/process` and `POST /api/sync/jobs/:jobId/snapshots` staged input for review, not direct writes to publicly offered sections.
- Unique active codes and matching titles were used for initial reconciliation. Unknown, incomplete, track/cohort-dependent, or inconsistent rows went to review.
- An administrator’s decision to accept or reject a course-code match was recorded with a reason and an audit log; the report did not verify administrative publication of groups.
- The extension reported `AWAITING_REVIEW`. Repeated final submissions were accepted only with the same SHA-256 fingerprint. Unverified enrollment remained `enrolledCountKnown: false`.
- The report referenced `tests/import-matching-review.test.ts`, `tests/import-staging-security.test.ts`, and `tests/sync-reconciliation.test.ts`. Verify present behavior on the exact current source rather than inferring it from this record.
