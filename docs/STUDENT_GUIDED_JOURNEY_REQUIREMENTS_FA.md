# DarsChin student journey and product acceptance requirements

**Owner decision, October 29, 2026 (1405/08/07).** These are binding acceptance requirements, not optional ideas. An item is complete only when the implementation is in `main`, QA is tied to the exact source revision, and any UX change has verified browser or device coverage. Status and test figures below record the October 29 work, not the current release.

## Product requirements

| ID | Requirement | Status and acceptance recorded on October 29 |
| --- | --- | --- |
| UX-01 | A clean, minimal, appealing RTL experience on desktop, laptop, tablet, and large displays, with legible typography, light and dark themes, and a genuinely responsive layout. | Base design exists. Final acceptance still needs real viewport and accessibility QA. |
| UX-02 | Mobile must feel like an app, not a shrunken website: compact header, bottom dock, independent panels, 44 px touch targets, safe areas, a stand-alone PWA with direct routes, minimal scrolling, and easy access to registration tools. | PR #65 integrated part of the shell. Real iPhone/Safari and Android end-to-end testing remained open. |
| PRIV-01 | Do not advertise administrative features or instructions to students or on the public landing page. Require permission before exposing admin access or help. | Some UI and API protections were merged. End-to-end testing with a regular student and direct links remained open. |
| AUTH-01 | Exactly one root/super-admin. Only root can assign managers and access levels. Delegated managers can also use their own student area. Students cannot access administration. | Root identity and user management were partly merged. Dual-workspace testing with actual roles remained open. |
| USER-01 | Central directory with name, mobile, and student-number search, role filters, and permission management. Excel export must be authorized and audited. | PR #60 merged search and XLSX. Privacy, data quality, and operational UX still needed testing. |
| SMS-01 | Use phone numbers only for essential service messages under a defined purpose, consent or another valid basis, limited access, opt-out, and audit. Never test with real users. | No operational SMS implementation or final policy had been accepted. |
| ADMIN-01 | Rebuild the whole admin experience around university → campus → faculty/degree → major → track → cohort → chart. Choose by name, not raw ID, with dependent selection and edit/add actions. | PRs #63 and #64 improved some selectors and reference validation. The full workflow remained open. |
| GRAPH-01 | Show prerequisites as arrows and corequisites as dashed lines. Support safe creation and removal by touch or mouse, full undergraduate chains, AND/OR rule editing, undo/redo, and optional 3D. | PRs #59, #61, #62, and #67 merged parts of the 2D graph, validation, and deletion. Full compound editing, history, 3D, and real-device QA remained open. |
| SCORE-01 | Rank courses using all direct and indirect dependencies through graduation, including branches and downstream course counts, not just next term. | Base analysis was in main. Ranking quality, exceptions, and student-facing explanations still needed verification. |
| POLICY-01 | Islamic Azad University rules by major, degree, and entry cohort and prerequisite/corequisite exceptions must be configurable, traceable to sources, and owner-verifiable. Never call a guessed rule official. | Existing defaults need audit. Common general-education rules for continuous nonmedical undergraduate degrees await owner clarification. Do not activate guessed rules. |
| QA-01 | Run independent Local Gate checks within the GitHub Actions constraints, verify exact source, and merge tested PRs before cleaning up finished branches under the applicable repository workflow. TNA is read-only reference, never a target for changes. Do not touch the VPS without explicit direction and a verified gate. | Applies to each stage; this historical checklist is not standing authorization to merge, delete branches, or deploy. |

## Required student journey

Do not present a new student with suggestions, a timetable, registration queue, and conflict checker all at once. Start with guided account setup. After completion, let students return to any completed step and open individual tools directly.

| Step | Student flow | Required outcome |
| --- | --- | --- |
| 0. Identify the academic profile | Confirm university, campus, major, degree, entry cohort, track, and target term through named, editable choices. | A valid profile. Never confirm demo defaults as factual student information. |
| 1. Record actual course history | Find and select passed courses. Record failures and retakes as separate attempts. Let students proceed with no passed courses after explicit confirmation. | Saved data in the student's server account, not just checked boxes. Later changes update the analysis. |
| 2. Establish term status | Explain normal or summer term, previous-term GPA, probation, honors or final-term status, and applicable minimum and maximum credits, with the reason, source, and confidence. Ask for student inputs as needed. | The server and verified policy are authoritative. Do not hard-code illustrative numbers (14 for probation, 24 for honors, 8 for summer) without official approval for the cohort and exceptions. |
| 3. Evaluate eligibility and priority | Separate eligible courses with reasons and chain-based priority, blocked courses with explanations, and courses needing review. Smart recommendations depend on verified data. | If the chart, student records, or provider data (Educationalyar in the original workflow) are incomplete, display uncertainty rather than definite eligibility. |
| 4. Build a preliminary wishlist | Let students choose, reorder, and remove potential courses, even 40 credits or more. Keep it separate from the eligible final plan. | Credit caps apply to the final registration plan, not the wishlist. Save on the server for the correct account and term without exposing personal data. |
| 5. Compare offerings, instructors, and conflicts | Compare actual offerings, instructors, class and exam times, days on campus, evidence-based quality, course requirements, and conflicts. Suggest a feasible combination. | Do not promise actual registration for an unoffered group. Show what remains on the wishlist and what is blocked. |
| 6. Prepare the manual registration queue | Only after group selection and API confirmation, show the final plan within the cap and a compact, sortable queue with copyable course and group codes and alternatives. | No automatic Educationalyar action in the original workflow without consent and review; no bypass of university rules. Final plan and wishlist remain separate. |

### Required acceptance case: Signals and Systems passed, Engineering Mathematics failed

- The student previously failed Engineering Mathematics. In a later term, an applicable approved corequisite exception after failure allowed the student to take Signals and Systems. They passed Signals and Systems but failed Engineering Mathematics again.
- Preserve the Signals and Systems pass. Do not count Engineering Mathematics as passed; it may still be recommended as a possible retake when applicable.
- Downstream prerequisite relationships must not fabricate passes for any course in the chain or erase a previously passed course.
- The exception must cite a valid approved rule for the relevant scope and cohort. It is not a universal rule. Evaluate subsequent courses from actual history and the applicable rules.

### Edge cases and completion

Cover first-term students with no passed courses, leaving and resuming the wizard, changing cohort or term without improper data loss, offline data exhaustion and network errors, 320 px phones through TVs, Back and deep links, probation/honors/final/summer rules, electives, unknown grades, changing an instructor or group without losing the wishlist, multi-day class and exam conflicts, and simultaneous admin/student registration without exposing admin functionality.

Completion must reflect real saved data, preferably on the server. Keep individual steps accessible without losing work. Reopening the already confirmed step from another workspace or the course editor is read-only. Reselecting the visible step leaves focus and browser history in place; changing to a different step still requires a matching save receipt. The course editor opened from the instructor workspace or final queue is a restorable registration subview: reload and browser Back/Forward restore the intended view without rewriting saved progress. Returning from the final queue to the instructor stage still requires explicit confirmation from the server. Once the queue is confirmed, students can reopen its read-only weekly and exam review and return to the same queue without resaving progress, changing course choices, or using the standalone timetable. The explicit confirmed review is distinct from an old pre-confirmation review link. Guided setup is the default for new students, but the full dashboard remains available afterward. Use simple Persian labels and make the purpose of each step clear. Accept the journey only after exercise of all steps, verification of the required scenario, and owner approval.

## Implementation plan recorded on October 29

Every relevant PR should update the applicable requirement with its actual status and QA evidence. The first implementation slice was an independent wishlist and a progressively guided flow on existing components, followed by recording failed attempts and introducing verifiable rules, then meaningful instructor comparison and schedule optimization. The example values 14/24/8 remain UX examples until their policy is verified.

## Historical implementation evidence

**First P0 slice, October 29, 2026:** The development branch implemented the seven-step `StudentJourneyStepper` with confirmation, Back, and progress stored by account and term; a low-density starting view; the independent `wishlist` route listing reviewable chart courses with reordering and room for dozens of credits; the separate `/api/student/wishlist` endpoint and catalog, without changing the final plan; reconstructed pass/fail history and the ability to pass after a failed attempt; the demo simulator; and Persian help.

The recorded gate tied all 337 text/source files to the branch revision. Frozen Bun installation, TypeScript, 405 tests across 73 files, build, and isolated API smoke all exited successfully. Remaining work at that date included instructor quality and broader optimization, authoritative verification of the failed-prerequisite exception, general-education charts, a complete admin rebuild and 3D graph, real iPhone/Android UX testing, owner acceptance, and production deployment and monitoring. No live SMS or release was performed; no new 14/24/8 rules were hard-coded, and no other repository or VPS was changed.

**Wishlist-to-offerings slice, October 29, 2026:** Step five links desired courses to actual offerings, shows wishlist order and coverage, and lets the student return to the wishlist. Server eligibility remains authoritative; the filter changes only presentation. Onboarding will not advance an empty wishlist to offerings or an offering-free plan to the registration queue. The wishlist remains separate from the final plan.

Instructor quality, attendance-day optimization, real mobile QA, and authoritative university rules remained open in this historical update. The decision is recorded as OWN-067; branch QA is reported separately.

### Same-day exams in smart schedule previews

Before a student applies a suggestion, show any unresolved same-day exam pairs by course and date. Include saved groups that would remain outside the wishlist. If published starts differ but the earlier exam has no verified end, do not claim the pair is conflict-free. This is a review notice, not an automatic save or a rejection; confirmed overlaps still block the affected suggestion, and adjacent verified times do not show the notice.

### Previewing linked courses in a complete proposed schedule

If a wishlist course has no currently selectable group and a reported prerequisite or co-requisite is also on the wishlist, asking for schedules evaluates the complete proposed course set plus known saved groups that would remain. Only the server can decide whether a reported prerequisite may be concurrent after a confirmed failed attempt; an ordinary prerequisite remains blocked. The authenticated preview is read-only and separate from the saved plan and manual eligibility controls. A failed or outdated preview cannot be applied; retrying only rechecks eligibility. Only an explicit apply submits one complete plan, and the server still validates every selected group, academic restriction, conflict, and credit limit.

Changing the wishlist, saved groups, or confirmed evaluation invalidates a server-checked dependency proposal. Local-only suggestions still refresh against the current verified data for the same wishlist. A pending response for the older state neither blocks a new request nor opens a proposal for the changed plan. Generating again is read-only.

### Reviewing courses that block a schedule suggestion

When the current eligibility report has no selectable group for a requested course, or a selectable group lacks a verifiable class time, the planner names the affected courses separately. Each action opens and focuses the matching group card. Courses without a confirmed name retain a numbered wishlist label. This is navigation only: reviewing an issue neither changes the wishlist nor applies a schedule. The server remains authoritative for an explicit apply.

### Review the saved-plan impact before applying a suggestion

When the current saved group records are complete, the planner lists the groups outside the wishlist that would remain and the saved groups each option would replace. The comparison uses the known current group and instructor, not an assumed registration. Generating or reviewing an option does not change the plan. There is no apply option if part of the saved plan cannot be identified, and an explicit apply still uses the existing server checks.

## Owner clarification — December 9, 2026

The owner rejects duplicated course-selection destinations and unnecessary stages. Merge recommendations and course selection into one screen; show next-term credit allowance and eligibility reasons in context. The required path is academic profile/history, term limits, intelligent course selection, instructor/time selection, weekly timetable, and a single ordered manual registration queue for Me'yar. Preserve the internally independent candidate list, final verified plan, fallback preferences, and saved data. Do not invent academic rules or remove useful functionality. The initial UX slice keeps historical stored step IDs (legacy recommendation step 3 maps to step 4), removes the separate recommendation destination from visible navigation, and reuses the saved selection component. Legacy direct links remain functional for compatibility; full separation of instructor/weekly plan/queue and simplification of remaining secondary navigation are subsequent acceptance work. Track #421 and #153. Exact-head tests pending; no deployment.

### Review the saved week before manual registration

In guided step 5, use the same saved primary groups to display a read-only weekly timetable before opening the manual queue. Group alternatives are not treated as concurrent classes. Missing records are called out instead of silently presenting an incomplete week as complete. The review link can be reloaded and does not change the stored step, wishlist, schedule, or priorities. Step 6 still requires the existing matching save receipt, and already-saved step 6 accounts can resume their queue directly. The standalone schedule remains separate and editable.

Editing courses from a confirmed queue opens the course picker without moving saved progress. When the student explicitly continues to teachers, a confirmed journey receipt reopens step 5 with the same wishlist, groups and priorities. Reload resumes the teacher workspace; the manual queue remains a separate next destination after the week review.

When a student switches workspaces while a guided progress request is pending, a matching receipt still saves progress without switching the current workspace or stealing focus. The student can reopen the confirmed step explicitly.

The guided week also offers a collapsed exam review using the same known saved primary groups. It shows published dates and times, and names groups without a known exam date. Opening or closing it changes no saved data or progress. It does not certify that the plan is conflict-free or enrolled.

If saved groups share an exam date but published clocks cannot establish whether they overlap, the calendar names the affected courses and asks the student to check their times. Verified adjacent times do not show this advisory. It never asserts a conflict from a common date alone and does not change validation or queue progress.


### Explain manual quick-copy availability alongside the confirmed queue

The queue shows a read-only weekly and exam review, correctly names Me’yar, and explains whether copying the next code is available or paused. A local check mark does not certify external enrollment, and a catalog-only code is not portal-verified. A missing, demo, or academically blocked code is not promoted to a new quick-copy action. Existing eligibility, verification, saved plan, course ordering and clipboard gates are unchanged.
