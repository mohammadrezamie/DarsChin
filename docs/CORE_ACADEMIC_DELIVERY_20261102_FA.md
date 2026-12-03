# DarsChin core academic capabilities: recorded delivery status

November 2, 2026.

The owner prioritized chart administration by university, degree, major and cohort; course-to-instructor selection; compact scheduling with instructor preferences; and planning across the path to graduation over repetitive minor fixes.

## What existed before the change

- The administration panel and authorized API could create draft charts by university, campus, degree, major and cohort and manage course and prerequisite/corequisite assignments. The on-page publishing flow was incomplete.
- Course-first selection, instructor and fallback groups, and the shared manual registration queue existed and needed browser validation and clearer guidance.
- `src/domain/recommendation-engine.ts` ranked courses using the full dependency chain, but this was not yet a semester-by-semester graduation plan.
- `src/domain/teacher-ratings.ts` used synthetic browser data only. Real instructor data, validation and privacy mechanisms were incomplete.
- The two-to-five-day automated scheduler did not yet exist.

## Recorded change

1. The deterministic bounded search in `src/domain/smart-schedule.ts` uses eligible groups, verified class times, class and confirmed exam-start conflicts, an attendance-day cap and the student's own instructor preferences. It caps states to keep mobile responsive; a limited search does not prove impossibility.
2. The student can preview and explicitly confirm a two-to-five-day suggestion from the instructor stage in the shared workflow. The plan API saves it together after server checks. No registration is submitted to Educationalyar. Existing sections outside the basket are not silently deleted; if they conflict, the complete proposal is rejected.
3. Chart administration shows counts for courses and relationships and allows explicit publication of a draft. The server rejects publishing without active courses or when another active chart exists for the same university, campus, degree, major and cohort; save failure restores the prior state.
4. Algorithm, publication API integration and data preservation are covered. Landing, demo and the existing server were unchanged.

## Open P0/P1 work at recording time

- **P0:** Complete end-to-end chart management: exact campus/faculty/major/degree/track/cohort filtering, prerequisites, publication, archive, versions, mobile checks and valid Iranian data.
- **P0:** Build a semester-by-semester path from the full chart, passed credits, term constraints and verified official rules.
- **P1:** Verify real instructor identity and published ratings. Use only a student's own preference until then; do not make up ratings.
- **P1:** Improve large searches and support multi-day and corequisite-linked groups. Do not claim global optimality.
- **Independent P0:** Await owner clarification and formal approval before enabling any new Islamic Azad University general-education rules for continuous nonmedical undergraduate degrees.

Run TypeScript, Vitest and build on the exact PR and merge commits; check real mobile browsers, access and demo behavior. Verify Pages/Vercel independently. At recording time the demo remained a temporary owner tool.

## Separate department planning requirement

On 5 Azar 1405, [the cohort pattern design](ADMIN_COHORT_PATTERN_PLANNER_FA.md) and [issue #138](https://github.com/mohammadrezamie/DarsChin/issues/138) recorded the owner's request for a separate department planner: required courses, minimal physical attendance days, and clashes across all sessions. At this checkpoint it was a requirement, not a shipped feature.

## Personal schedule ranking fix (December 2, 2026)

In the “Fewest days and gaps between classes” mode, the planner ranks the schedules it finds by attendance days first, total gaps between classes second, and instructor preference third. Shorter gaps or a preferred instructor can no longer make a schedule with more attendance days rank higher. The separate instructor-first mode is unchanged. The search remains bounded and does not guarantee a global optimum. Attendance limits, conflict checks, and academic rules are unchanged. The regression tests use synthetic schedules and groups in `tests/smart-schedule-core.test.ts`.
