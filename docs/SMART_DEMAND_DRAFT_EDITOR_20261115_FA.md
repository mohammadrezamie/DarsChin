# Smart demand drafts and privacy-preserving reports

**Original delivery: November 15, 2026 (24 Aban 1405).** Department managers should work with actual course data instead of copying external forms and transferring responses manually. This record follows the [first form-builder slice](DEMAND_FORM_BUILDER_PRODUCTION_20261115_FA.md); its test and rollout statuses are historical.

## Edit a draft in its existing academic scope

The editor controls title, description, questions, schedule, selected courses, per-course minimums, and target term. `PUT /api/demand/surveys/:id/draft` accepts the new fields optionally for backward compatibility. When changing courses, submit both the selection and its minimums together. The server rechecks active courses, duplicates, unknown IDs, the 100-course limit, track, chart, and cohort.

A draft's university, campus, degree, major, cohort, and chart cannot be changed in place. Create a separate survey for a different academic scope. After opening or receiving the first response, changes to questions, courses, and minimums through this endpoint return `409`. Save the change and management audit together with one `db.save`, restoring the previous state if the write fails.

The browser loads courses from the draft's own chart independently of new-form creation. A late response from the previous form must not overwrite the current form. Warn about courses removed or deactivated in the chart and let the manager remove them before saving. Students cannot edit drafts.

## Conditional questions and presets

- Optional `visibleWhen: {questionId, equals}` can reference one answer to an earlier single-choice or rating question. Reject self-references, forward references, cycles, unsupported source types, and unknown options.
- The student sees the dependent question only when the condition is met. If the controlling answer changes, clear previously entered hidden answers from client state. The server rejects hidden answers even if submitted by a modified client and enforces required answers only for visible questions. Revalidate edited responses.
- The interactive preview uses the same answer control as the student form but does not save preview responses. Completion counts only required questions that are visible.
- The university survey preset covers preferred hours, preferred attendance days, two to five days per week, course urgency, and a conditional explanation of urgency. These are survey preferences, not approved academic rules.

## Subsequent priorities

| Priority | Work | Acceptance |
| --- | --- | --- |
| P0 | Real mobile journey with two cohorts and minimal roles | Sign in, see only authorized forms, submit and edit responses, and check reports for leakage. |
| P0 | Persistent data and isolated staging | Tested backup and restore, restart health, disk failure handling, and rollback. |
| P0 | Gradual transition from JSON to transactional storage | Concurrent requests do not lose responses. |
| P1 | Versioned templates and department-specific question coverage | Apply a template to a chart and cohort without transferring responses. |
| P1 | Offerings decision support based on demand and thresholds | Recommend groups for human review, never create them automatically. |
| P1 | Queued Niazpardaz notices with recipient consent and deduplication | No unauthorized or non-opt-in sending; audit events and rate limits. |
| P1 | Aggregate reporting by preferred day and time | Categorized output without personal identifiers. |
| P2 | Form pagination and advanced conditional branching | Add only if needed and after mobile testing. |

No deployment, demo or landing change, VPS access, or academic-policy change was part of this work. Text and student identifiers still require `demand.export` and audit. Exact-commit CI, real phone UX, staging, and authorized SMS testing remain separate. Revert the PR to roll back the code. Older forms without `visibleWhen` still show all questions.

## November 24, 2026: conditional aggregates

Count eligible respondents per question separately from all participants. Exclude stale hidden answers, unknown options, duplicate choices, and type mismatches from valid responses, and preserve the declared option order. Aggregate reports never expose free text. The additive `visibleCount` field is backward-compatible: the UI falls back to the answer count if the old response has no visibility count.

Domain acceptance covers the branch, option order, answer types, and privacy; then run TypeScript, Vitest, and build on the exact PR revision. This read-only report change did not alter permissions, stored answers, rules, the landing page, or servers. At the point recorded, the code was on the branch and neither its gate nor deployment was verified. Revert does not require a data migration.

## November 24, 2026: standalone question statistics export

After PR #130 passed its gate and merged into `main` at `8bfc05b`, a follow-up added question-only CSV export in the custom-question results. `GET /api/demand/surveys/:id/questions.csv` uses the scoped aggregate-report permissions, supports `format=json` for browser handling and direct download otherwise, and sets `Cache-Control: no-store`.

- Include eligible and valid response counts, completion as a percentage of eligible respondents, and per-option counts and percentages of valid responses for that question. Multiple-choice percentages may total over 100%. A zero denominator is displayed as an em dash.
- Text questions report the number of valid answers and mark the text private. Do not export names, student numbers, identifiers, or response text. The separately authorized and audited private export is unchanged.
- The original course-statistics export is unchanged. Reuse CSV cell escaping and stale-response protections. The demo uses the same statistical helper, without uploading synthetic data to the real product.
- HTTP coverage includes counts and percentages, zero denominators, option order, privacy, out-of-scope managers, unauthenticated requests, and direct download. The implementation and tests were on the branch when recorded; run its exact PR gate before relying on them. Roll back by reverting, without migration, policy change, or server operations.

## November 24, 2026: offerings decision support

After PR #131 passed and merged at `b7c60df`, a follow-up grouped courses by positive demand, meeting the suggested threshold, below threshold, and no threshold. Name/code search accepts Persian and Arabic digits and common Persian/Arabic letter variants. Managers can sort by demand count, gap (courses below threshold first), self-reported final term, or course name. A zero threshold means unset, never approval to offer, and has no progress bar.

The tool uses only the authorized survey's aggregate report, resets filters when the report changes, and adds no personal data, permissions, API changes, automatic group creation, or academic rules. Five domain/render tests cover classification, ordering, search, thresholds, and empty results. Exact PR QA and real mobile tests remain separate. Revert requires no data or server changes.

## November 26, 2026: participation statistics

After PR #132 passed and merged at `cee0f79`, the additive `participation` field separated respondents with and without requested courses, total valid requests, and three self-reported final-term states. Duplicate course choices within one answer and IDs outside the survey do not count. Average demand uses recorded respondents only and invents no number for empty results. This is not a student-population response rate, and self-reported final term is not official graduation confirmation.

The same scoped permissions apply. The report adds six aggregate counters and no new names, student numbers, identifiers, or text. The UI also supports the old response shape. Four domain/render tests cover totals, invalid data, an empty form, and the meaning of the counts. Exact-commit TypeScript, tests, and build, and real mobile QA are separate. Revert changes neither stored data nor the VPS.
