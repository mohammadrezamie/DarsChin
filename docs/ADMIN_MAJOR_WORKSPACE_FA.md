# A major-first academic administration workspace

> Owner decision, October 25, 2026: [OWN-024 through OWN-026](OWNER_DECISIONS_FA.md). This document also follows `AGENTS.md`. The goal is fast, safe demand-survey setup for electrical engineering undergraduates at the Science and Research Branch, with room for other majors later.

## Default administrator flow

1. Open **Majors, degree levels, and curriculum charts**. Search by major or choose a card such as Electrical Engineering.
2. Select the **degree level** inside the major. Programs with the same name can use a single navigation card, but each degree retains its own records and internal key.
3. View and add **tracks for that degree level**. A track is optional in the demand survey and student profile; not having one does not block the flow.
4. In the same view, see **intake years, campus curriculum charts, and draft/active status**, with clear actions for chart courses and eligibility rules.
5. Choose the **campus and intake year** to create a chart as a **draft**. The initial name and version are generated automatically; advanced options can override them.
6. After completing a chart, go directly to the department demand survey. Create a survey for one, several, or all intakes without collapsing their distinct charts.

## Keep technical identifiers out of the interface, not the database

- Preserve unique database IDs and relational keys (`provinceId`, `degreeLevelId`, `majorId`, `trackId`, `entryYearId`, and `curriculumId`). Removing them would break permissions, chart relationships, and survey history.
- Administrators see names, search, selectors, related cards, and Persian labels instead of reading or typing IDs. New internal codes use `INTERNAL-...` and must not be presented as official ministry or Educationalyar codes.
- Real course codes, group codes, and official campus codes are not database IDs. Where needed, keep them as clearly labeled optional expert fields.
- The previous `provinces`, `degrees`, `tracks`, `entry-years`, and `curricula` menus moved to optional advanced structure settings. Old routes are retained for compatibility and complex corrections; their relationship lookups should show names.
- The chart version/intake distinction is preserved. Grouping by the major's displayed name never merges stored records.

## Implementation and permissions

- UI: `src/components/AdminMajorWorkspace.tsx` and `src/domain/admin-major-tree.ts`. Main administration entry point: `majors`.
- Majors, degree levels, tracks, campuses, and intake years use `server/routes/academic.ts` with `system.settings.manage`. Chart creation uses `server/routes/curriculum.ts` with `curriculum.manage`. Controls do not bypass permissions; failures show a Persian error.
- `AdminCurriculumBuilder` handles chart course details. `AdminAcademicRules` edits each chart's conditions. The administrator sets each course's credit requirements in its chart; they are not derived from a question to the owner.
- Draft status is not official approval. Production use of the eligibility engine still requires authoritative academic rules and the complete quality gate.
- Demand-only administrators do not automatically gain access to the global structure. Their permissions remain separate and scoped.

## Risks and pre-merge acceptance

1. Show existing same-named programs at different degree levels, multiple intakes, and distinct tracks without changing identity or relationships.
2. Create programs, degree levels, tracks, and charts without typing technical IDs. Reject duplicate names within the same scope, duplicate intakes, and an invalid intake selection on the server.
3. Check Persian RTL usability at 320, 390, and 430 pixels, in light and dark modes, without unnecessary horizontal scrolling.
4. Reject deletion of a track linked to a chart or student. Reject requests without permission with HTTP 403 and no disclosure of personal data.
5. On the exact commit, run local TypeScript, Vitest, build, and API smoke checks plus browser QA outside production. A ready Vercel preview and source review do not replace executed tests.
6. Direct deletion or archival of majors and degree levels was deliberately omitted pending dependency review and migration, to preserve student and survey history. A future safe archival operation should replace direct deletion.

## Recorded status

At recording time the UI and API were in draft [#37](https://github.com/mohammadrezamie/DarsChin/pull/37) and operational testing, merge, or deployment had not yet been confirmed. This document and the owner decisions were on `main` to preserve the product requirement.
