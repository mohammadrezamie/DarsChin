# Islamic Azad University academic rules intake

**Status: awaiting direct product owner clarification and approval.** This is a repository decision record and intake form. It is not an official regulation or permission to change the engine.

## How to collect academic information

[Owner decisions OWN-022 and OWN-023](OWNER_DECISIONS_FA.md), approved October 25, 2026: configure each course's minimum completed credits, prerequisites and corequisites without an artificial list limit, and compound conditions as editable data in the chart's own administration panel. This applies to internships and projects as well. A chart is scoped to the university, campus, degree, major, entry cohort, and version. The owner or a manager enters chart data later; do not ask the owner to supply every individual value. Do not hard-code specific course thresholds or relationships, supply them as mandatory defaults, or apply them across cohorts. Without verified data, report that configuration or review is needed, not definite eligibility.

### When to ask the owner

First check the current authoritative regulation and applicable circulars, including affected cohorts and effective dates. Ask a short question only if those sources leave genuine ambiguity about how a rule or competing exceptions apply. Cite the provision and give a boundary example, such as whether transferred credits count toward completed credits or whether a final-term exception overrides a separate minimum. Do not ask for internship or project credit counts or for the prerequisite list of a specific course.

Do not extend an existing owner decision to other cohorts without establishing its scope. The previous direction to ask the owner for every course value is superseded. See [the dated source review and its evidence limits](ACADEMIC_REGULATION_RESEARCH_FA.md).

## Approval workflow

For each rule, record the exact language, official source and date or circular number (link or image when available), scope (university campus, degree, cohort, major, year, and term), one allowed and one disallowed example, and any exceptions. The owner must mark the rule approved before adding tests and changing implementation.

Until then, keep current rules unchanged. Do not add thresholds or exceptions based on guesses, personal experience, another program, or unverified web information. Earlier examples in [the project history](MASTER_PROMPT.md) do not replace formal review.

## Decision register

| ID | Topic | Required detail | Official source | Status | Approval date |
| --- | --- | --- | --- | --- | --- |
| IAU-01 | Normal-term credit limits | Degree, GPA condition, minimum, maximum | Pending | Awaiting approval | — |
| IAU-02 | GPA needed to raise the credit cap | Prior-term or cumulative GPA, comparison, exceptions | Pending | Awaiting approval | — |
| IAU-03 | Summer-term credit limits | Degree and exceptions | Pending | Awaiting approval | — |
| IAU-04 | Final-term eligibility | Definition, remaining credits, exceptions | Pending | Awaiting approval | — |
| IAU-05 | Prerequisites | Pass, failure, withdrawal, grade, concurrent term | Pending | Awaiting approval | — |
| IAU-06 | Corequisites | Definition, enrollment order, concurrent enrollment | Pending | Awaiting approval | — |
| IAU-07 | Failed courses and concurrent-enrollment exceptions | Exact condition; exceptions by major, degree, and term | Pending | Awaiting approval | — |
| IAU-08 | Retaking a passed course | Prohibition or exceptional permissions | Pending | Awaiting approval | — |
| IAU-09 | Courses outside the credit cap | Course type, approval, administrator settings | Pending | Awaiting approval | — |
| IAU-10 | Class and exam overlaps | Eligibility criteria and decision rules | Pending | Awaiting approval | — |
| IAU-11 | Chart, cohort, track, and change of major | Chart precedence, transfer equivalency, restrictions | Pending | Awaiting approval | — |
| IAU-12 | Academic standing, probation, and time limits | Exact criteria and enrollment effect | Pending | Awaiting approval | — |
| IAU-13 | Internship, project, and practical courses | Special rules, hours, and stages | Pending | Awaiting approval | — |
| IAU-14 | Local regulations and exceptions | Distinction between official regulation and campus decision | Pending | Awaiting approval | — |

## Template for adding or changing a rule

- **ID and title:** IAU-XX / …
- **Exact rule in plain language:** …
- **Authoritative text or reference and effective date:** …
- **Degree / major / cohort / university / term:** …
- **Required inputs:** …
- **Decision formula or algorithm:** …
- **Allowed example:** …
- **Disallowed example:** …
- **Exceptions and precedence:** …
- **Missing data behavior:** Unknown or another approved status, not a definite result.
- **Owner decision and date:** Pending.
- **Issue, PR, and tests after approval:** …

## Implementation references

- Policy and evaluation: `src/domain/academic-policy.ts` and `src/domain/eligibility-engine.ts`.
- Configuration and API: `server/db/database.ts` and `server/routes/eligibility.ts`.
- Tests: `tests/academic-iaurules.test.ts` and `tests/engine.test.ts`.
- Prior decisions and examples: [project history](MASTER_PROMPT.md).

Every rule-changing PR must specify the IAU-XX identifier, source, approval date, boundary-case tests, effect on students, and rollback. Without approval, leave the rule unchanged even if current behavior appears wrong.

## Consistent earned credits across curriculum progress, transcripts, and eligibility

Curriculum progress uses the same existing criteria as the transcript and eligibility check to determine whether a course attempt counts as passed. If a record is marked as passed but contains a grade below the system’s existing minimum, its credits do not count toward curriculum progress. Older records without a grade still count as before when they are not marked as failed or absent. No passing threshold, academic regulation, or exception has been added. Regression tests compare the real transcript and eligibility routes using synthetic data.
