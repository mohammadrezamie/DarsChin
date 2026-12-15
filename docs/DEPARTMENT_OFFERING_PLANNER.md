# Department-wide next-term offering planner

**Owner directive: December 9, 2026.** Decision OWN-DEPARTMENT-OFFERINGS-20261209. [Implementation issue #418](https://github.com/mohammadrezamie/DarsChin/issues/418). Status: requested; not implemented. Proposed high product priority; release-blocking status and implementation sequence are not yet approved.

## Required product boundary

The department manager must be able to plan what the department teaches next term, who teaches each course, and on which days and at which times. Demand assessment is a decision input, not a substitute for an offering plan. The workspace covers the whole major at one degree level, in the manager's authorized university and campus, for one target term. For example, all bachelor's Electrical Engineering courses together, with separate plans for master's and doctoral levels. Do not require entry-year or specialization selection, split the timetable by them, or confuse this with the existing cohort recommendation tool (#138). Cohort and track information may inform aggregate demand, but must not partition the plan or impose student timetable constraints.

Only courses owned by the department are in scope. General education and other departments' courses are not managed here merely because they occur in a curriculum chart. Maintain explicit, authorized ownership; ambiguous course ownership must be resolved, not guessed. Keep curriculum versions, recommended student patterns, demand surveys, proposed offerings, and confirmed offerings distinct.

## Manager workflow

1. Choose the authorized major, degree and target term. Review department-owned course candidates, aggregate demand across relevant cohorts and tracks, existing offerings and missing information. Avoid double counting overlapping surveys; distinguish submitted demand from verified enrollment and do not manufacture a participation denominator.
2. Maintain teaching resources: faculty members, visiting lecturers and teaching assistants; course qualifications, availability by weekday and time, applicable individual workload ceilings, current allocations and remaining capacity. Record role-specific authority and supervision requirements where confirmed. Teaching assistants are not presumed interchangeable with faculty. No fixed university workload limits may be invented. Course credits, contact hours and credited teaching load may differ; use institution-confirmed rules.
3. Build the proposed course and section list. Assign eligible instructors, teaching days, start/end times and all sessions for each section. Multiple sections can satisfy demand; retain unallocated demand and explain manual additions or deferrals. Where known, room, capacity, delivery mode and equipment constraints can be considered as additional engineering proposals.
4. Work on one department-wide weekly timetable, with editable assignments, locking fixed sections, and alternative suggestions. Schedule according to instructor-provided availability. Different sections of the same or different courses may overlap freely. Do not optimize, penalize, warn about, or reject overlaps based on hypothetical student course choices. Check only actual teaching-resource feasibility, such as a single instructor being double-booked, availability, workload ceiling, course eligibility, or confirmed resource constraints. Student timetable conflict checking belongs to the separate student course-selection planner.
5. Review and save versioned drafts. Confirm the plan through an explicit authorized action; never imply that confirmation constitutes publication in Me'yar. Use revision checks and revalidation after changes to demand, personnel, availability or constraints. Preserve existing offerings until a separately authorized publication workflow exists.

## Outputs

- One readable weekly grid covering every scheduled section of the selected major and degree, with course, section, instructor, day and time. Persian-first RTL; accessible desktop and mobile layouts. No mandatory cohort or track filters.
- Excel workbook with a weekly grid and structured section/assignment rows; proposed workload and unmet-demand sheets. Image export (PNG) of the actual weekly plan, suitable for sharing or printing; PDF/print layout is an optional additional proposal. Exports must match the selected plan revision and identify its draft/confirmed status. Do not expose private student identities or private faculty availability details in shared timetables.
- Provide actionable conflict and missing-data explanations. Optimization objectives such as demand coverage and workload balance are proposals; student course overlap is not an optimization objective for this workspace; document actual assumptions and distinguish feasible, approximate, and infeasible results. Do not silently drop requested courses or claim guaranteed optimality.

## Implementation phases (proposed)

| Phase | Acceptance |
| --- | --- |
| 1 | Department-owned course scope and versioned demand inputs; configurable teaching resource and workload model with validation |
| 2 | Pure assignment and scheduling constraint engine, deterministic synthetic tests, explicit infeasibility and missing-information handling |
| 3 | Scoped manager API, revision-safe drafts, audit, atomic storage, and Persian RTL weekly editor |
| 4 | Demand-aware recommendations, manual overrides with reasons, Excel and PNG parity, mobile/desktop and both-theme acceptance |
| 5 | Confirmed plans and separately approved integration with the existing offering catalog; no automatic Me'yar publication |

## Security and verification

Use least privilege for read, edit, confirm and export operations. Validate university/campus/major/degree/term and course ownership on every server route, never trust client scope. Enforce revoked permissions immediately; protect personnel records and demand data, keep audit events non-sensitive, and fail closed on persistence errors. Real student or instructor records never belong in the public repository, demo, logs, screenshots or CI artifacts. No production deployment is authorized by this decision.

Synthetic tests must cover different degree levels, department/general-course separation, overlapping demand, faculty/visiting/assistant restrictions, individual workload and availability, duplicate sections, instructor overlaps, independent parallel classes, unavailable resources, invalid or ambiguous assignments, revision conflicts, cross-scope access, disk errors, and exact export parity. Require the exact implementation-head quality, API and browser gates before merging. Related: #150, #154, #287, #138, #141. The existing cohort planner remains independent.

## Owner clarification — December 9, 2026

The owner explicitly clarified that department offering management should not attempt to eliminate overlaps between courses for students. Multiple sections can run at the same time, and instructors' available times drive offerings. Students are responsible for checking their own selected course timetable using the independent student planner. Retain actual instructor double-booking and other confirmed resource feasibility checks; those are not student conflicts. Acceptance requires a valid overlapping schedule across different instructors to be accepted without student-conflict warnings or penalties. No change to the student planner or cohort recommendation feature is authorized by this clarification.

## Vahedchi scheduler integration boundary — December 15, 2026

The standalone [University Course Scheduler](https://github.com/mohammadrezamie/university-course-scheduler) is the initial Vahedchi V1 candidate; this repository is the future full-product successor. Preserve stable identities and history and require a verified migration and parity review before any replacement. The standalone [atomic additions implementation](https://github.com/mohammadrezamie/university-course-scheduler/pull/64) passed [27 locked Rust integration tests](https://github.com/mohammadrezamie/university-course-scheduler/actions/runs/49539449621) at exact head `3238d6d921b99b6b46fa4528926fbdb3c659afa5` and merged into its main branch; it remains research-only; it stages explicit additions under a fresh global revision and writes all sections and audit events in one transaction or rolls them all back. This is a potential reusable transactional pattern, not an adopted runtime or implementation in DarsChin. The existing department-manager policy above remains authoritative: do not transfer hypothetical student overlap warnings or hard cohort constraints into this workspace merely because standalone scheduling supports explicit institutional cohort rules. Reconcile this policy difference with authorized institutional requirements during integration; keep the student planner separate. No real data, deployment, automatic publication, or cutover is authorized.

The atomic qualification covers simultaneous authenticated editors (one complete winner), second-event failure rollback and exact encrypted logical recovery with retired sessions. The standalone [bounded course-progress projection](https://github.com/mohammadrezamie/university-course-scheduler/pull/65) has a verified initial 150-course traversal; the combined 500-course populated profile remains pending. Neither is production integration or authority to change the existing department-manager policy.
